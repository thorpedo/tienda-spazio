-- =====================================================================
-- Seguridad (revisión 2026-12-13) + auditoría de acciones
-- =====================================================================
--  1. Auditoría: audit_log guarda quién cambió qué (antes/después) en las
--     tablas de negocio. Solo la leen los administradores; nadie la edita.
--  2. Pedidos y reembolsos: importes, pago y factura solo cambian a través
--     de las funciones de negocio (mark_order_paid, cancel_order, reembolsos).
--  3. Notas internas: fuera del alcance del cliente.
--  4. Devoluciones e incidencias: el cliente no puede saltarse las reglas
--     llamando a la API directamente.
--  5. Límite de pedidos por IP/email en el checkout.
--  6. Buckets: tipos de archivo y tamaño máximo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Auditoría
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  actor_id    uuid,                 -- null = sistema (checkout, webhooks)
  actor_email text,
  actor_role  text not null,        -- admin | staff | cliente | sistema
  action      text not null,        -- INSERT | UPDATE | DELETE
  table_name  text not null,
  record_id   text,
  changes     jsonb                 -- INSERT/DELETE: fila; UPDATE: {campo: [antes, después]}
);
create index audit_log_created_idx on public.audit_log(created_at desc);
create index audit_log_record_idx  on public.audit_log(table_name, record_id);
create index audit_log_actor_idx   on public.audit_log(actor_id, created_at desc);

alter table public.audit_log enable row level security;
create policy "auditoria: admin lee" on public.audit_log for select using (public.is_admin());
revoke insert, update, delete, truncate on public.audit_log from anon, authenticated;
revoke all on public.audit_log from anon;

create or replace function public.forbid_audit_change()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'El registro de auditoría no se puede modificar ni borrar';
end $$;
create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function public.forbid_audit_change();

create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_role  text;
  v_old   jsonb;
  v_new   jsonb;
  v_diff  jsonb := '{}'::jsonb;
  v_key   text;
  v_id    text;
begin
  if v_uid is null then
    v_role := 'sistema';
  else
    select role::text into v_role from public.user_roles where user_id = v_uid;
    v_role := coalesce(v_role, 'cliente');
  end if;

  if tg_op = 'INSERT' then
    v_new := to_jsonb(new); v_id := v_new->>'id'; v_diff := v_new;
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old); v_id := v_old->>'id'; v_diff := v_old;
  else
    v_old := to_jsonb(old); v_new := to_jsonb(new); v_id := v_new->>'id';
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key <> 'updated_at' and (v_new->v_key) is distinct from (v_old->v_key) then
        v_diff := v_diff || jsonb_build_object(v_key, jsonb_build_array(v_old->v_key, v_new->v_key));
      end if;
    end loop;
    if v_diff = '{}'::jsonb then return null; end if;   -- nada relevante cambió
  end if;

  insert into public.audit_log(actor_id, actor_email, actor_role, action, table_name, record_id, changes)
  values (v_uid, auth.jwt()->>'email', v_role, tg_op, tg_table_name, coalesce(v_id, v_new->>'user_id', v_old->>'user_id'), v_diff);
  return null;
end $$;
revoke execute on function public.audit_row_change() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'user_roles', 'store_settings', 'categories', 'products', 'product_images', 'product_variants',
    'stock_movements', 'orders', 'order_items', 'refunds', 'returns', 'return_items',
    'incidents', 'incident_messages'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.audit_row_change()', t || '_audit', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2. Pedidos: importes, pago y factura solo por funciones de negocio
-- ---------------------------------------------------------------------
create or replace function public.guard_order_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.role() = 'service_role'
     or coalesce(current_setting('app.trusted_order_write', true), 'off') = 'on' then
    return new;
  end if;

  if new.number is distinct from old.number
     or new.customer_id is distinct from old.customer_id
     or new.email is distinct from old.email
     or new.currency is distinct from old.currency
     or new.subtotal_cents is distinct from old.subtotal_cents
     or new.shipping_cents is distinct from old.shipping_cents
     or new.discount_cents is distinct from old.discount_cents
     or new.tax_cents is distinct from old.tax_cents
     or new.total_cents is distinct from old.total_cents
     or new.refunded_cents is distinct from old.refunded_cents
     or new.payment_status is distinct from old.payment_status
     or new.payment_provider is distinct from old.payment_provider
     or new.payment_reference is distinct from old.payment_reference
     or new.paid_at is distinct from old.paid_at
     or new.cancelled_at is distinct from old.cancelled_at
     or new.invoice_number is distinct from old.invoice_number
     or new.invoiced_at is distinct from old.invoiced_at
     or new.created_at is distinct from old.created_at then
    raise exception 'Importes, pago y factura solo se cambian con las acciones del backoffice';
  end if;

  -- Cambios de estado permitidos a mano (pagar y cancelar van por RPC)
  if new.status is distinct from old.status and not (
       (old.status = 'paid'       and new.status in ('processing', 'shipped'))
    or (old.status = 'processing' and new.status = 'shipped')
    or (old.status = 'shipped'    and new.status = 'delivered')) then
    raise exception 'No se puede pasar el pedido de % a %', old.status, new.status;
  end if;
  return new;
end $$;
create trigger orders_guard before update on public.orders
  for each row execute function public.guard_order_update();

-- Las funciones de negocio marcan su escritura como de confianza
create or replace function public.assign_invoice_number(p_order_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_number text; v_series text;
begin
  select invoice_number into v_number from public.orders where id = p_order_id for update;
  if v_number is not null then return v_number; end if;
  select invoice_series into v_series from public.store_settings limit 1;
  v_number := coalesce(v_series, 'FS') || '-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 5, '0');
  perform set_config('app.trusted_order_write', 'on', true);
  update public.orders set invoice_number = v_number, invoiced_at = now() where id = p_order_id;
  perform set_config('app.trusted_order_write', 'off', true);
  return v_number;
end $$;
revoke execute on function public.assign_invoice_number(uuid) from public, anon, authenticated;

create or replace function public.mark_order_paid(p_order_id uuid, p_reference text default null)
returns void language plpgsql security definer set search_path = public as $$
declare it record;
begin
  if auth.role() <> 'service_role' and not public.is_staff() then
    raise exception 'No autorizado';
  end if;

  perform set_config('app.trusted_order_write', 'on', true);
  update public.orders
     set status = 'paid', payment_status = 'paid', paid_at = now(),
         payment_reference = coalesce(p_reference, payment_reference)
   where id = p_order_id and payment_status = 'unpaid' and status = 'pending';
  if not found then
    raise exception 'Pedido inexistente, cancelado o ya pagado';
  end if;
  perform set_config('app.trusted_order_write', 'off', true);

  for it in select variant_id, quantity from public.order_items
            where order_id = p_order_id and variant_id is not null loop
    insert into public.stock_movements(variant_id, type, quantity, order_id, note)
    values (it.variant_id, 'sale', -it.quantity, p_order_id, 'Venta');
  end loop;

  perform public.assign_invoice_number(p_order_id);
  insert into public.order_events(order_id, type, message) values (p_order_id, 'status_change', 'Pedido pagado');
end $$;

create or replace function public.cancel_order(p_order_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; it record;
begin
  if not public.is_staff() then raise exception 'No autorizado'; end if;

  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then raise exception 'Pedido inexistente'; end if;
  if o.status in ('shipped', 'delivered', 'cancelled') then
    raise exception 'No se puede cancelar un pedido en estado %', o.status;
  end if;

  if o.status in ('paid', 'processing') then
    for it in select variant_id, quantity from public.order_items
              where order_id = p_order_id and variant_id is not null loop
      insert into public.stock_movements(variant_id, type, quantity, order_id, note)
      values (it.variant_id, 'sale_cancel', it.quantity, p_order_id, 'Cancelación');
    end loop;
  end if;

  perform set_config('app.trusted_order_write', 'on', true);
  update public.orders set status = 'cancelled', cancelled_at = now() where id = p_order_id;
  perform set_config('app.trusted_order_write', 'off', true);
  insert into public.order_events(order_id, type, message)
  values (p_order_id, 'status_change', 'Pedido cancelado' || coalesce(': ' || p_reason, ''));
end $$;

create or replace function public.sync_order_refunds()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_order uuid := coalesce(new.order_id, old.order_id);
  v_refunded int;
  v_total int;
begin
  select coalesce(sum(amount_cents), 0) into v_refunded
    from public.refunds where order_id = v_order and status = 'succeeded';
  select total_cents into v_total from public.orders where id = v_order;

  if v_refunded > v_total then
    raise exception 'El total reembolsado (%) supera el total del pedido (%)', v_refunded, v_total;
  end if;

  perform set_config('app.trusted_order_write', 'on', true);
  update public.orders
     set refunded_cents = v_refunded,
         payment_status = case
           when v_refunded = 0 then payment_status
           when v_refunded >= v_total then 'refunded'::public.payment_status
           else 'partially_refunded'::public.payment_status end
   where id = v_order;
  perform set_config('app.trusted_order_write', 'off', true);
  return null;
end $$;

-- ---------------------------------------------------------------------
-- 2b. Reembolsos: no se borran; solo se resuelve el estado de los pendientes
-- ---------------------------------------------------------------------
drop policy "reembolsos: staff gestiona" on public.refunds;
create policy "reembolsos: staff crea" on public.refunds
  for insert with check (public.is_staff());
create policy "reembolsos: staff actualiza" on public.refunds
  for update using (public.is_staff()) with check (public.is_staff());

create or replace function public.guard_refund_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.role() = 'service_role' then return new; end if;
  if new.order_id is distinct from old.order_id
     or new.return_id is distinct from old.return_id
     or new.amount_cents is distinct from old.amount_cents
     or new.method is distinct from old.method
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Un reembolso registrado no se puede modificar; registra otro o márcalo como fallido';
  end if;
  if new.status is distinct from old.status and old.status <> 'pending' then
    raise exception 'Solo se puede cambiar el estado de un reembolso pendiente';
  end if;
  return new;
end $$;
create trigger refunds_guard before update on public.refunds
  for each row execute function public.guard_refund_update();

-- ---------------------------------------------------------------------
-- 3. Notas internas fuera del alcance del cliente
-- ---------------------------------------------------------------------
-- La nota interna de las devoluciones pasa a una tabla solo para el equipo.
create table public.return_internal_notes (
  return_id  uuid primary key references public.returns(id) on delete cascade,
  note       text not null,
  updated_at timestamptz not null default now()
);
alter table public.return_internal_notes enable row level security;
create policy "notas devolucion: staff" on public.return_internal_notes
  for all using (public.is_staff()) with check (public.is_staff());
revoke all on public.return_internal_notes from anon;
create trigger return_internal_notes_updated_at before update on public.return_internal_notes
  for each row execute function public.set_updated_at();
create trigger return_internal_notes_audit after insert or update or delete on public.return_internal_notes
  for each row execute function public.audit_row_change();

insert into public.return_internal_notes(return_id, note)
select id, internal_note from public.returns where internal_note is not null and internal_note <> '';
alter table public.returns drop column internal_note;

-- orders.notes no lo usa la aplicación (las notas van a order_events, solo staff).
do $$
begin
  if exists (select 1 from public.orders where notes is not null and notes <> '') then
    raise exception 'orders.notes tiene contenido: revísalo antes de aplicar esta migración';
  end if;
end $$;
alter table public.orders drop column notes;

-- ---------------------------------------------------------------------
-- 4. Devoluciones e incidencias: reglas también en la base de datos
-- ---------------------------------------------------------------------
drop policy "devoluciones: cliente solicita" on public.returns;
create policy "devoluciones: cliente solicita" on public.returns
  for insert with check (
    status = 'requested' and customer_id = auth.uid()
    and return_tracking is null and approved_at is null and received_at is null and closed_at is null
    and exists (
      select 1 from public.orders o
       where o.id = order_id and o.customer_id = auth.uid()
         and o.status in ('shipped', 'delivered')
         and coalesce(o.delivered_at, o.shipped_at, now()) > now() - interval '30 days'));

drop policy "lineas devolucion: cliente añade" on public.return_items;
create policy "lineas devolucion: cliente añade" on public.return_items
  for insert with check (condition = 'pending' and not restocked and exists (
    select 1 from public.returns r
      join public.order_items oi on oi.order_id = r.order_id
     where r.id = return_id and oi.id = order_item_id
       and r.customer_id = auth.uid() and r.status = 'requested'));

drop policy "incidencias: cliente abre" on public.incidents;
create policy "incidencias: cliente abre" on public.incidents
  for insert with check (
    customer_id = auth.uid() and status = 'open' and priority = 'normal'
    and assigned_to is null and resolved_at is null
    and (email is null or lower(email) = lower(auth.jwt()->>'email'))
    and (order_id is null or exists (
      select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())));

-- ---------------------------------------------------------------------
-- 5. Límite de pedidos en el checkout (lo usa el servidor con la clave secret)
-- ---------------------------------------------------------------------
create table public.rate_limit_hits (
  id         bigint generated always as identity primary key,
  bucket     text not null,          -- p.ej. 'checkout:ip:<hash>' o 'checkout:email:<hash>'
  created_at timestamptz not null default now()
);
create index rate_limit_hits_bucket_idx on public.rate_limit_hits(bucket, created_at desc);
alter table public.rate_limit_hits enable row level security;   -- sin políticas: solo service_role
revoke all on public.rate_limit_hits from anon, authenticated;

-- Registra un intento y dice si sigue dentro del límite. Limpia lo antiguo.
create or replace function public.rate_limit_hit(p_bucket text, p_max int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  delete from public.rate_limit_hits where created_at < now() - interval '1 day';
  select count(*) into v_count from public.rate_limit_hits
   where bucket = p_bucket and created_at > now() - make_interval(secs => p_window_seconds);
  if v_count >= p_max then return false; end if;
  insert into public.rate_limit_hits(bucket) values (p_bucket);
  return true;
end $$;
revoke execute on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;

-- ---------------------------------------------------------------------
-- 6. Buckets: tipos y tamaños permitidos
-- ---------------------------------------------------------------------
update storage.buckets
   set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'], file_size_limit = 5242880
 where id = 'product-images';
-- El logo admite SVG (solo lo suben administradores y se muestra como <img>)
update storage.buckets
   set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'], file_size_limit = 2097152
 where id = 'branding';

-- ---------------------------------------------------------------------
-- 7. search_path fijo en funciones auxiliares (aviso del linter de Supabase)
-- ---------------------------------------------------------------------
alter function public.set_updated_at()      set search_path = public;
alter function public.guard_stock_on_hand() set search_path = public;
alter function public.forbid_change()       set search_path = public;

-- ---------------------------------------------------------------------
-- 8. Registro de accesos (logins) con IP. Se borran a los 180 días.
-- ---------------------------------------------------------------------
create table public.login_events (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind       text not null check (kind in ('login', 'login_failed', 'login_blocked', 'logout', 'signup', 'password_reset_request', 'password_change')),
  user_id    uuid,
  email      text,
  ip         inet,
  user_agent text
);
create index login_events_created_idx on public.login_events(created_at desc);
create index login_events_ip_idx      on public.login_events(ip, kind, created_at desc);
create index login_events_email_idx   on public.login_events(lower(email), created_at desc);

alter table public.login_events enable row level security;
create policy "accesos: admin lee" on public.login_events for select using (public.is_admin());
revoke all on public.login_events from anon;
revoke insert, update, delete, truncate on public.login_events from authenticated;
create trigger login_events_immutable before update on public.login_events
  for each row execute function public.forbid_audit_change();

-- Lo llama el servidor (clave secret) en cada acceso; de paso borra lo que pase de 180 días.
create or replace function public.record_login_event(
  p_kind text, p_email text, p_user_id uuid, p_ip text, p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ip inet;
begin
  begin v_ip := nullif(p_ip, '')::inet; exception when others then v_ip := null; end;
  delete from public.login_events where created_at < now() - interval '180 days';
  insert into public.login_events(kind, email, user_id, ip, user_agent)
  values (p_kind, left(lower(p_email), 254), p_user_id, v_ip, left(p_user_agent, 300));
end $$;
revoke execute on function public.record_login_event(text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_login_event(text, text, uuid, text, text) to service_role;

-- Bloqueo anti fuerza bruta: 10 fallos de login desde una IP en 15 minutos
-- bloquean esa IP 15 minutos (queda registrado como 'login_blocked').
create or replace function public.login_ip_blocked(p_ip text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_ip inet; v_fails int;
begin
  begin v_ip := nullif(p_ip, '')::inet; exception when others then return false; end;
  if v_ip is null then return false; end if;
  perform pg_advisory_xact_lock(hashtext('login_block:' || host(v_ip)));

  if exists (select 1 from public.login_events
              where ip = v_ip and kind = 'login_blocked' and created_at > now() - interval '15 minutes') then
    return true;
  end if;

  select count(*) into v_fails from public.login_events
   where ip = v_ip and kind = 'login_failed' and created_at > now() - interval '15 minutes'
     and created_at > coalesce((select max(created_at) from public.login_events
                                 where ip = v_ip and kind = 'login_blocked'), '-infinity');
  if v_fails >= 10 then
    insert into public.login_events(kind, ip, user_agent) values ('login_blocked', v_ip, 'Bloqueo automático: 10 fallos en 15 min');
    return true;
  end if;
  return false;
end $$;
revoke execute on function public.login_ip_blocked(text) from public, anon, authenticated;
grant execute on function public.login_ip_blocked(text) to service_role;
