-- =====================================================================
-- Pagos con TPV virtual (Getnet by Santander, plataforma Redsys)
-- =====================================================================
--  1. Ajustes → Pagos: activar TPV, modo pruebas/real, Bizum, pago manual.
--     Las CLAVES del TPV no van aquí: viven en las variables de entorno.
--  2. payment_attempts: cada intento de cobro enviado al TPV (un pedido
--     puede tener varios si el cliente reintenta).
--  3. El servidor (clave secret) puede cancelar pedidos: pedidos por TPV
--     sin pagar que caducan y pagos que llegan sin stock.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Ajustes de pago
-- ---------------------------------------------------------------------
alter table public.store_settings
  add column tpv_enabled                 boolean not null default false,
  add column tpv_test_mode               boolean not null default true,
  add column tpv_bizum_enabled           boolean not null default false,
  add column manual_payment_enabled      boolean not null default true,
  add column manual_payment_instructions text,
  add column tpv_last_notification_at    timestamptz;

-- Siempre debe quedar al menos una forma de pago
alter table public.store_settings
  add constraint store_settings_some_payment check (tpv_enabled or manual_payment_enabled);

-- ---------------------------------------------------------------------
-- 2. Intentos de cobro en el TPV
-- ---------------------------------------------------------------------
create table public.payment_attempts (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.orders(id) on delete cascade,
  provider           text not null default 'getnet',
  tpv_order          text not null unique check (tpv_order ~ '^[0-9]{4}[0-9A-Za-z]{0,8}$'),
  method             text not null check (method in ('card', 'bizum')),
  test_mode          boolean not null,
  amount_cents       int not null check (amount_cents > 0),
  status             text not null default 'pending'
                     check (status in ('pending', 'authorized', 'denied', 'refunded_auto')),
  response_code      text,                  -- Ds_Response de Redsys
  authorization_code text,                  -- Ds_AuthorisationCode
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index payment_attempts_order_idx on public.payment_attempts(order_id, created_at desc);
create trigger payment_attempts_updated_at before update on public.payment_attempts
  for each row execute function public.set_updated_at();
create trigger payment_attempts_audit after insert or update or delete on public.payment_attempts
  for each row execute function public.audit_row_change();

-- Solo el servidor escribe (clave secret); el equipo lo consulta en el pedido.
alter table public.payment_attempts enable row level security;
create policy "intentos de pago: staff lee" on public.payment_attempts for select using (public.is_staff());
revoke all on public.payment_attempts from anon;
revoke insert, update, delete, truncate on public.payment_attempts from authenticated;

-- ---------------------------------------------------------------------
-- 3. Cancelación por el servidor
-- ---------------------------------------------------------------------
create or replace function public.cancel_order(p_order_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; it record;
begin
  if auth.role() <> 'service_role' and not public.is_staff() then
    raise exception 'No autorizado';
  end if;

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
revoke execute on function public.cancel_order(uuid, text) from public, anon;
grant  execute on function public.cancel_order(uuid, text) to authenticated, service_role;

-- Pedidos con TPV sin pagar durante más de 2 horas: se cancelan solos.
-- Lo llama el checkout de vez en cuando (no hace falta cron).
create or replace function public.expire_tpv_orders()
returns int language plpgsql security definer set search_path = public as $$
declare o record; n int := 0;
begin
  for o in select id from public.orders
            where payment_provider = 'getnet' and status = 'pending' and payment_status = 'unpaid'
              and created_at < now() - interval '2 hours'
              and not exists (select 1 from public.payment_attempts a
                               where a.order_id = orders.id and a.status = 'authorized')
            for update skip locked loop
    perform public.cancel_order(o.id, 'pago no completado en 2 horas');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.expire_tpv_orders() from public, anon, authenticated;
grant  execute on function public.expire_tpv_orders() to service_role;
