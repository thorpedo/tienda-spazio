-- =====================================================================
-- Tipos de envío (Ajustes → Envíos)
-- =====================================================================
--  1. shipping_types: nombre, precio e importe desde el que es gratis.
--  2. store_settings.default_shipping_type_id: el que se aplica a los
--     productos que no tienen uno propio. Siempre hay uno.
--  3. products.shipping_type_id: tipo propio del producto (null = predeterminado).
--  Un pedido paga un solo envío: el más caro de los que lleva.
-- =====================================================================

create table public.shipping_types (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique check (length(btrim(name)) between 1 and 60),
  price_cents     int  not null check (price_cents >= 0),                          -- IVA incluido; 0 = gratis
  free_from_cents int  check (free_from_cents is null or free_from_cents > 0),     -- null = nunca gratis por importe
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger shipping_types_updated_at before update on public.shipping_types
  for each row execute function public.set_updated_at();
create trigger shipping_types_audit after insert or update or delete on public.shipping_types
  for each row execute function public.audit_row_change();

-- Precios públicos (se ven en el carrito y en los términos); solo los administradores los cambian.
alter table public.shipping_types enable row level security;
create policy "envíos: lectura pública" on public.shipping_types for select using (true);
create policy "envíos: admin crea" on public.shipping_types
  for insert to authenticated with check ((select public.is_admin()));
create policy "envíos: admin edita" on public.shipping_types
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "envíos: admin borra" on public.shipping_types
  for delete to authenticated using ((select public.is_admin()));
grant select on public.shipping_types to anon;
grant select, insert, update, delete on public.shipping_types to authenticated;
grant all on public.shipping_types to service_role;

-- Mismas tarifas que había hasta ahora: 4,95 € y gratis desde 60 €
insert into public.shipping_types (name, price_cents, free_from_cents) values ('Envío estándar', 495, 6000);

alter table public.store_settings
  add column default_shipping_type_id uuid references public.shipping_types(id) on delete restrict;
update public.store_settings set default_shipping_type_id = (select id from public.shipping_types limit 1);
alter table public.store_settings alter column default_shipping_type_id set not null;

alter table public.products
  add column shipping_type_id uuid references public.shipping_types(id) on delete set null;
create index products_shipping_type_idx on public.products(shipping_type_id);
