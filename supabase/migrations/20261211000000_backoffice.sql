-- =====================================================================
-- Spazio en Blanco · Backoffice (catálogo, stock y postventa)
-- Migración para Supabase (Postgres 15+)
-- =====================================================================
-- Principios:
--  * El stock NUNCA se edita a mano: todo cambio entra como fila en
--    stock_movements y un trigger actualiza product_variants.
--  * Los precios se guardan en céntimos (integer) para evitar redondeos.
--  * Los pedidos guardan una "foto" del producto (nombre, SKU, precio)
--    para que editar el catálogo no altere pedidos pasados.
--  * RLS: el público lee el catálogo activo; cada cliente ve solo lo
--    suyo; el personal (staff/admin) gestiona todo.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.app_role            as enum ('admin', 'staff');
create type public.product_status      as enum ('draft', 'active', 'archived');
create type public.stock_movement_type as enum (
  'purchase',      -- entrada de mercancía de proveedor
  'adjustment',    -- ajuste manual / inventario (+ o -)
  'sale',          -- salida por pedido pagado
  'sale_cancel',   -- reposición por pedido cancelado
  'return',        -- reposición por devolución recibida en buen estado
  'damaged'        -- baja por rotura/merma
);
create type public.order_status   as enum ('pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled');
create type public.payment_status as enum ('unpaid', 'paid', 'partially_refunded', 'refunded', 'failed');
create type public.return_status  as enum ('requested', 'approved', 'rejected', 'received', 'refunded', 'closed');
create type public.return_reason  as enum ('size', 'defective', 'not_as_described', 'wrong_item', 'changed_mind', 'other');
create type public.item_condition as enum ('pending', 'resellable', 'damaged');
create type public.refund_status  as enum ('pending', 'succeeded', 'failed');
create type public.refund_method  as enum ('original_payment', 'store_credit', 'bank_transfer', 'manual');
create type public.incident_type  as enum ('shipping_delay', 'lost_package', 'damaged_in_transit', 'wrong_item', 'missing_item', 'quality', 'billing', 'other');
create type public.incident_status   as enum ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed');
create type public.incident_priority as enum ('low', 'normal', 'high', 'urgent');

-- ---------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Roles de personal
-- ---------------------------------------------------------------------
create table public.user_roles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       public.app_role not null,
  created_at timestamptz not null default now()
);

-- security definer para que las políticas RLS puedan consultarla sin recursión
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid());
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'admin');
$$;

-- ---------------------------------------------------------------------
-- Catálogo
-- ---------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.categories(id) on delete set null,
  name        text not null,
  slug        text not null unique,
  position    int  not null default 0,
  created_at  timestamptz not null default now()
);

create table public.products (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid references public.categories(id) on delete set null,
  name             text not null,
  slug             text not null unique,
  description      text,
  status           public.product_status not null default 'draft',
  base_price_cents int  not null check (base_price_cents >= 0),
  compare_at_cents int  check (compare_at_cents is null or compare_at_cents >= 0),
  tax_rate         numeric(5,2) not null default 21.00,
  seo_title        text,
  seo_description  text,
  created_by       uuid references auth.users(id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index products_status_idx   on public.products(status);
create index products_category_idx on public.products(category_id);
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products(id) on delete cascade,
  storage_path text not null,           -- ruta dentro del bucket "product-images"
  alt          text,
  position     int  not null default 0,
  created_at   timestamptz not null default now()
);
create index product_images_product_idx on public.product_images(product_id, position);

create table public.product_variants (
  id                  uuid primary key default gen_random_uuid(),
  product_id          uuid not null references public.products(id) on delete cascade,
  sku                 text not null unique,
  options             jsonb not null default '{}'::jsonb,   -- p.ej. {"talla":"M","color":"Blanco"}
  price_cents         int  check (price_cents is null or price_cents >= 0), -- null = usa base_price_cents
  stock_on_hand       int  not null default 0,   -- solo lo modifica el trigger de stock_movements
  low_stock_threshold int  not null default 2,
  is_active           boolean not null default true,
  position            int  not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint stock_non_negative check (stock_on_hand >= 0)
);
create index product_variants_product_idx on public.product_variants(product_id);
create trigger product_variants_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

-- Vista práctica para el backoffice: stock con alerta de mínimo
create or replace view public.inventory_overview with (security_invoker = true) as
select v.id as variant_id, v.sku, v.options, v.stock_on_hand, v.low_stock_threshold,
       (v.stock_on_hand <= v.low_stock_threshold) as low_stock,
       p.id as product_id, p.name as product_name, p.status as product_status
from public.product_variants v
join public.products p on p.id = v.product_id;

-- ---------------------------------------------------------------------
-- Pedidos
-- ---------------------------------------------------------------------
create sequence public.order_number_seq start 1001;

create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  number             bigint not null unique default nextval('public.order_number_seq'),
  customer_id        uuid references auth.users(id) on delete set null,
  email              text not null,
  status             public.order_status   not null default 'pending',
  payment_status     public.payment_status not null default 'unpaid',
  currency           text not null default 'EUR',
  subtotal_cents     int not null default 0,
  shipping_cents     int not null default 0,
  discount_cents     int not null default 0,
  tax_cents          int not null default 0,
  total_cents        int not null default 0,
  refunded_cents     int not null default 0,
  shipping_address   jsonb,
  billing_address    jsonb,
  payment_provider   text,                  -- 'stripe', 'redsys', ...
  payment_reference  text,                  -- p.ej. payment_intent de Stripe
  carrier            text,
  tracking_number    text,
  notes              text,                  -- nota interna
  paid_at            timestamptz,
  shipped_at         timestamptz,
  delivered_at       timestamptz,
  cancelled_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index orders_customer_idx on public.orders(customer_id);
create index orders_status_idx   on public.orders(status, created_at desc);
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders(id) on delete cascade,
  variant_id       uuid references public.product_variants(id) on delete set null,
  product_name     text not null,   -- copia en el momento de la compra
  sku              text not null,
  options          jsonb not null default '{}'::jsonb,
  unit_price_cents int  not null check (unit_price_cents >= 0),
  quantity         int  not null check (quantity > 0),
  total_cents      int  generated always as (unit_price_cents * quantity) stored
);
create index order_items_order_idx on public.order_items(order_id);

-- Historial / línea de tiempo del pedido (cambios de estado, notas, emails)
create table public.order_events (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders(id) on delete cascade,
  type       text not null,          -- 'status_change', 'note', 'refund', 'email', ...
  message    text,
  data       jsonb,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events(order_id, created_at);

-- ---------------------------------------------------------------------
-- Movimientos de stock
-- ---------------------------------------------------------------------
create table public.stock_movements (
  id          uuid primary key default gen_random_uuid(),
  variant_id  uuid not null references public.product_variants(id) on delete cascade,
  type        public.stock_movement_type not null,
  quantity    int  not null check (quantity <> 0),  -- positivo entra, negativo sale
  order_id    uuid references public.orders(id) on delete set null,
  return_id   uuid,                                  -- FK añadida tras crear returns
  note        text,
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index stock_movements_variant_idx on public.stock_movements(variant_id, created_at desc);

create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.stock_movement', 'on', true);
  update public.product_variants
     set stock_on_hand = stock_on_hand + new.quantity
   where id = new.variant_id;
  perform set_config('app.stock_movement', 'off', true);
  return new;  -- si queda negativo, salta el check stock_non_negative y se aborta
end $$;

create trigger stock_movements_apply after insert on public.stock_movements
  for each row execute function public.apply_stock_movement();

-- Nadie (ni el staff) puede tocar stock_on_hand salvo a través de un movimiento
create or replace function public.guard_stock_on_hand()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.stock_on_hand <> 0 then
    raise exception 'El stock inicial se registra con un movimiento de tipo purchase o adjustment';
  end if;
  if tg_op = 'UPDATE' and new.stock_on_hand is distinct from old.stock_on_hand
     and coalesce(current_setting('app.stock_movement', true), 'off') <> 'on' then
    raise exception 'El stock solo se modifica creando un movimiento de stock';
  end if;
  return new;
end $$;
create trigger product_variants_guard_stock before insert or update on public.product_variants
  for each row execute function public.guard_stock_on_hand();

-- Los movimientos son un libro contable: no se editan ni se borran
create or replace function public.forbid_change()
returns trigger language plpgsql as $$
begin
  raise exception 'Los movimientos de stock no se pueden modificar; crea un ajuste.';
end $$;
create trigger stock_movements_immutable before update or delete on public.stock_movements
  for each row execute function public.forbid_change();

-- ---------------------------------------------------------------------
-- Postventa: devoluciones, reembolsos, incidencias
-- ---------------------------------------------------------------------
create sequence public.return_number_seq start 1;

create table public.returns (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique default ('RMA-' || lpad(nextval('public.return_number_seq')::text, 5, '0')),
  order_id      uuid not null references public.orders(id) on delete cascade,
  customer_id   uuid references auth.users(id) on delete set null default auth.uid(),
  status        public.return_status not null default 'requested',
  customer_note text,
  internal_note text,
  return_tracking text,
  approved_at   timestamptz,
  received_at   timestamptz,
  closed_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index returns_order_idx  on public.returns(order_id);
create index returns_status_idx on public.returns(status, created_at desc);
create trigger returns_updated_at before update on public.returns
  for each row execute function public.set_updated_at();

alter table public.stock_movements
  add constraint stock_movements_return_fk foreign key (return_id) references public.returns(id) on delete set null;

create table public.return_items (
  id            uuid primary key default gen_random_uuid(),
  return_id     uuid not null references public.returns(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  quantity      int  not null check (quantity > 0),
  reason        public.return_reason not null,
  reason_detail text,
  condition     public.item_condition not null default 'pending',
  restocked     boolean not null default false
);
create index return_items_return_idx on public.return_items(return_id);

create table public.refunds (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.orders(id) on delete cascade,
  return_id          uuid references public.returns(id) on delete set null,
  amount_cents       int  not null check (amount_cents > 0),
  method             public.refund_method not null default 'original_payment',
  status             public.refund_status not null default 'pending',
  reason             text,
  provider_reference text,       -- id del reembolso en Stripe/Redsys
  created_by         uuid references auth.users(id) default auth.uid(),
  processed_at       timestamptz,
  created_at         timestamptz not null default now()
);
create index refunds_order_idx on public.refunds(order_id);

-- Mantiene orders.refunded_cents y payment_status al día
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

  update public.orders
     set refunded_cents = v_refunded,
         payment_status = case
           when v_refunded = 0 then payment_status
           when v_refunded >= v_total then 'refunded'::public.payment_status
           else 'partially_refunded'::public.payment_status end
   where id = v_order;
  return null;
end $$;

create trigger refunds_sync after insert or update or delete on public.refunds
  for each row execute function public.sync_order_refunds();

create table public.incidents (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid references public.orders(id) on delete set null,
  customer_id uuid references auth.users(id) on delete set null default auth.uid(),
  email       text,
  type        public.incident_type     not null default 'other',
  status      public.incident_status   not null default 'open',
  priority    public.incident_priority not null default 'normal',
  subject     text not null,
  assigned_to uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index incidents_status_idx on public.incidents(status, priority, created_at desc);
create trigger incidents_updated_at before update on public.incidents
  for each row execute function public.set_updated_at();

create table public.incident_messages (
  id          uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  author_id   uuid references auth.users(id) on delete set null default auth.uid(),
  is_internal boolean not null default false,   -- nota interna, el cliente no la ve
  body        text not null,
  created_at  timestamptz not null default now()
);
create index incident_messages_incident_idx on public.incident_messages(incident_id, created_at);

-- ---------------------------------------------------------------------
-- Operaciones de negocio (RPC desde el backoffice o desde webhooks)
-- ---------------------------------------------------------------------

-- Marca un pedido como pagado y descuenta stock (llamar desde el webhook de pago
-- con la service_role key, o desde el backoffice para pagos manuales).
create or replace function public.mark_order_paid(p_order_id uuid, p_reference text default null)
returns void language plpgsql security definer set search_path = public as $$
declare it record;
begin
  if auth.role() <> 'service_role' and not public.is_staff() then
    raise exception 'No autorizado';
  end if;

  update public.orders
     set status = 'paid', payment_status = 'paid', paid_at = now(),
         payment_reference = coalesce(p_reference, payment_reference)
   where id = p_order_id and payment_status = 'unpaid';
  if not found then
    raise exception 'Pedido inexistente o ya pagado';
  end if;

  for it in select variant_id, quantity from public.order_items
            where order_id = p_order_id and variant_id is not null loop
    insert into public.stock_movements(variant_id, type, quantity, order_id, note)
    values (it.variant_id, 'sale', -it.quantity, p_order_id, 'Venta');
  end loop;

  insert into public.order_events(order_id, type, message) values (p_order_id, 'status_change', 'Pedido pagado');
end $$;

-- Cancela un pedido; si estaba pagado y sin enviar, devuelve el stock.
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

  update public.orders set status = 'cancelled', cancelled_at = now() where id = p_order_id;
  insert into public.order_events(order_id, type, message)
  values (p_order_id, 'status_change', 'Pedido cancelado' || coalesce(': ' || p_reason, ''));
end $$;

-- Recepciona una devolución: repone en stock lo que llega revendible
-- y da de baja lo dañado (solo deja constancia, no suma).
create or replace function public.receive_return(p_return_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.returns; it record;
begin
  if not public.is_staff() then raise exception 'No autorizado'; end if;

  select * into r from public.returns where id = p_return_id for update;
  if r.id is null then raise exception 'Devolución inexistente'; end if;
  if r.status <> 'approved' then
    raise exception 'Solo se recepcionan devoluciones aprobadas (estado actual: %)', r.status;
  end if;
  if exists (select 1 from public.return_items where return_id = p_return_id and condition = 'pending') then
    raise exception 'Indica el estado (revendible / dañado) de todas las líneas antes de recepcionar';
  end if;

  for it in select ri.id, ri.quantity, oi.variant_id
              from public.return_items ri
              join public.order_items oi on oi.id = ri.order_item_id
             where ri.return_id = p_return_id and ri.condition = 'resellable'
               and not ri.restocked and oi.variant_id is not null loop
    insert into public.stock_movements(variant_id, type, quantity, order_id, return_id, note)
    values (it.variant_id, 'return', it.quantity, r.order_id, p_return_id, 'Devolución ' || r.number);
    update public.return_items set restocked = true where id = it.id;
  end loop;

  update public.returns set status = 'received', received_at = now() where id = p_return_id;
  insert into public.order_events(order_id, type, message, data)
  values (r.order_id, 'return', 'Devolución ' || r.number || ' recibida', jsonb_build_object('return_id', p_return_id));
end $$;

-- Una devolución no puede pedir más unidades de las compradas
create or replace function public.check_return_quantity()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_bought int; v_returned int;
begin
  select quantity into v_bought from public.order_items where id = new.order_item_id;
  select coalesce(sum(ri.quantity), 0) into v_returned
    from public.return_items ri join public.returns r on r.id = ri.return_id
   where ri.order_item_id = new.order_item_id and r.status <> 'rejected' and ri.id <> new.id;
  if v_returned + new.quantity > v_bought then
    raise exception 'Se intentan devolver % uds. pero solo quedan % por devolver', new.quantity, v_bought - v_returned;
  end if;
  return new;
end $$;
create trigger return_items_check before insert or update on public.return_items
  for each row execute function public.check_return_quantity();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.user_roles        enable row level security;
alter table public.categories        enable row level security;
alter table public.products          enable row level security;
alter table public.product_images    enable row level security;
alter table public.product_variants  enable row level security;
alter table public.stock_movements   enable row level security;
alter table public.orders            enable row level security;
alter table public.order_items       enable row level security;
alter table public.order_events      enable row level security;
alter table public.returns           enable row level security;
alter table public.return_items      enable row level security;
alter table public.refunds           enable row level security;
alter table public.incidents         enable row level security;
alter table public.incident_messages enable row level security;

-- Roles: cada usuario ve su rol; solo admin los gestiona
create policy "roles: ver el propio o admin" on public.user_roles
  for select using (user_id = auth.uid() or public.is_admin());
create policy "roles: admin gestiona" on public.user_roles
  for all using (public.is_admin()) with check (public.is_admin());

-- Catálogo: lectura pública de lo activo, gestión por staff
create policy "categorias: lectura pública" on public.categories for select using (true);
create policy "categorias: staff gestiona" on public.categories
  for all using (public.is_staff()) with check (public.is_staff());

create policy "productos: lectura pública activos" on public.products
  for select using (status = 'active' or public.is_staff());
create policy "productos: staff gestiona" on public.products
  for all using (public.is_staff()) with check (public.is_staff());

create policy "imagenes: lectura pública" on public.product_images
  for select using (public.is_staff() or exists (
    select 1 from public.products p where p.id = product_id and p.status = 'active'));
create policy "imagenes: staff gestiona" on public.product_images
  for all using (public.is_staff()) with check (public.is_staff());

create policy "variantes: lectura pública" on public.product_variants
  for select using (public.is_staff() or (is_active and exists (
    select 1 from public.products p where p.id = product_id and p.status = 'active')));
create policy "variantes: staff gestiona" on public.product_variants
  for all using (public.is_staff()) with check (public.is_staff());

create policy "movimientos: staff lee" on public.stock_movements for select using (public.is_staff());
create policy "movimientos: staff crea" on public.stock_movements
  for insert with check (public.is_staff() and type in ('purchase', 'adjustment', 'damaged'));

-- Pedidos: el cliente ve los suyos; staff todo. La creación la hace el checkout
-- en el servidor (service_role), así que no hay política de insert para clientes.
create policy "pedidos: cliente ve los suyos" on public.orders
  for select using (customer_id = auth.uid() or public.is_staff());
create policy "pedidos: staff edita" on public.orders
  for update using (public.is_staff()) with check (public.is_staff());

create policy "lineas: cliente ve las suyas" on public.order_items
  for select using (public.is_staff() or exists (
    select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));

create policy "eventos: staff" on public.order_events
  for all using (public.is_staff()) with check (public.is_staff());

-- Devoluciones: el cliente solicita y consulta las suyas; staff gestiona
create policy "devoluciones: ver" on public.returns
  for select using (customer_id = auth.uid() or public.is_staff());
create policy "devoluciones: cliente solicita" on public.returns
  for insert with check (
    status = 'requested' and customer_id = auth.uid() and exists (
      select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()
        and o.status in ('shipped', 'delivered')));
create policy "devoluciones: staff gestiona" on public.returns
  for all using (public.is_staff()) with check (public.is_staff());

create policy "lineas devolucion: ver" on public.return_items
  for select using (public.is_staff() or exists (
    select 1 from public.returns r where r.id = return_id and r.customer_id = auth.uid()));
create policy "lineas devolucion: cliente añade" on public.return_items
  for insert with check (condition = 'pending' and not restocked and exists (
    select 1 from public.returns r where r.id = return_id
      and r.customer_id = auth.uid() and r.status = 'requested'));
create policy "lineas devolucion: staff gestiona" on public.return_items
  for all using (public.is_staff()) with check (public.is_staff());

create policy "reembolsos: ver" on public.refunds
  for select using (public.is_staff() or exists (
    select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy "reembolsos: staff gestiona" on public.refunds
  for all using (public.is_staff()) with check (public.is_staff());

-- Incidencias: el cliente abre y conversa; las notas internas solo las ve el staff
create policy "incidencias: ver" on public.incidents
  for select using (customer_id = auth.uid() or public.is_staff());
create policy "incidencias: cliente abre" on public.incidents
  for insert with check (customer_id = auth.uid() and status = 'open' and assigned_to is null
    and (order_id is null or exists (
      select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())));
create policy "incidencias: staff gestiona" on public.incidents
  for all using (public.is_staff()) with check (public.is_staff());

create policy "mensajes: ver" on public.incident_messages
  for select using (public.is_staff() or (not is_internal and exists (
    select 1 from public.incidents i where i.id = incident_id and i.customer_id = auth.uid())));
create policy "mensajes: cliente escribe" on public.incident_messages
  for insert with check (not is_internal and author_id = auth.uid() and exists (
    select 1 from public.incidents i where i.id = incident_id and i.customer_id = auth.uid()
      and i.status not in ('closed')));
create policy "mensajes: staff gestiona" on public.incident_messages
  for all using (public.is_staff()) with check (public.is_staff());

-- Las funciones de negocio solo se llaman por RPC autenticado (comprueban staff dentro)
revoke execute on function public.mark_order_paid(uuid, text) from public, anon;
revoke execute on function public.cancel_order(uuid, text)    from public, anon;
revoke execute on function public.receive_return(uuid)         from public, anon;
grant  execute on function public.mark_order_paid(uuid, text) to authenticated, service_role;
grant  execute on function public.cancel_order(uuid, text)    to authenticated;
grant  execute on function public.receive_return(uuid)         to authenticated;

-- ---------------------------------------------------------------------
-- Storage: bucket público para imágenes de producto, escritura solo staff
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "product-images: lectura pública" on storage.objects
  for select using (bucket_id = 'product-images');
create policy "product-images: staff sube" on storage.objects
  for insert with check (bucket_id = 'product-images' and public.is_staff());
create policy "product-images: staff edita" on storage.objects
  for update using (bucket_id = 'product-images' and public.is_staff());
create policy "product-images: staff borra" on storage.objects
  for delete using (bucket_id = 'product-images' and public.is_staff());

-- ---------------------------------------------------------------------
-- Primer admin (ejecutar a mano en el SQL editor tras registrarte):
--   insert into public.user_roles (user_id, role)
--   select id, 'admin' from auth.users where email = 'TU_EMAIL';
-- ---------------------------------------------------------------------
