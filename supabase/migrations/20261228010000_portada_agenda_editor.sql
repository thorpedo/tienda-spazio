-- =====================================================================
-- Página de inicio y agenda editables (backoffice → Portada y Agenda), rol editor
-- =====================================================================
--  1. home_page: una sola fila con la cabecera (foto, título, texto, botón)
--     y la franja de productos recientes.
--  2. home_sections: secciones de foto + texto, ordenables y ocultables.
--  3. events: agenda pública de cursos y eventos (informativa, sin reservas).
--  4. Bucket "content-images" para las fotos de ambas.
--  5. Rol editor: solo puede cambiar la portada y la agenda. Hasta ahora is_staff() daba
--     por bueno cualquier rol, así que se limita a admin y staff: sin eso un
--     editor podría leer pedidos y clientes.
-- =====================================================================

alter type public.app_role add value if not exists 'editor';

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role in ('admin', 'staff'));
$$;

-- role::text porque un valor de enum recién añadido no se puede usar en la misma transacción
create function public.can_edit_content()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role::text in ('admin', 'staff', 'editor'));
$$;
grant execute on function public.can_edit_content() to anon, authenticated, service_role;

create table public.home_page (
  id             boolean primary key default true check (id),   -- una sola fila
  title          text not null default 'Spazio en Blanco' check (length(btrim(title)) between 1 and 120),
  body           text check (length(body) <= 1000),
  image_path     text,
  image_alt      text check (length(image_alt) <= 200),
  button_text    text check (length(button_text) <= 40),        -- null = sin botón
  button_href    text check (length(button_href) <= 500),
  show_products  boolean not null default true,
  products_title text check (length(products_title) <= 120),
  updated_at     timestamptz not null default now()
);
insert into public.home_page (id, body, button_text, button_href, products_title)
values (true, 'Artesanía y cursos', 'Ver la tienda', '/tienda', 'Novedades');

create table public.home_sections (
  id          uuid primary key default gen_random_uuid(),
  position    int not null default 0,
  title       text check (length(title) <= 120),
  body        text check (length(body) <= 5000),
  image_path  text,
  image_alt   text check (length(image_alt) <= 200),
  button_text text check (length(button_text) <= 40),
  button_href text check (length(button_href) <= 500),
  is_visible  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.events (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(btrim(title)) between 1 and 120),
  starts_at   timestamptz not null,
  ends_at     timestamptz check (ends_at >= starts_at),
  location    text check (length(location) <= 200),
  body        text check (length(body) <= 5000),
  image_path  text,
  image_alt   text check (length(image_alt) <= 200),
  button_text text check (length(button_text) <= 40),
  button_href text check (length(button_href) <= 500),
  is_visible  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index events_starts_at_idx on public.events(starts_at);

create trigger home_page_updated_at before update on public.home_page
  for each row execute function public.set_updated_at();
create trigger home_sections_updated_at before update on public.home_sections
  for each row execute function public.set_updated_at();
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();
create trigger home_page_audit after insert or update or delete on public.home_page
  for each row execute function public.audit_row_change();
create trigger home_sections_audit after insert or update or delete on public.home_sections
  for each row execute function public.audit_row_change();

create trigger events_audit after insert or update or delete on public.events
  for each row execute function public.audit_row_change();

alter table public.home_page enable row level security;
alter table public.home_sections enable row level security;
alter table public.events enable row level security;

create policy "inicio: lectura pública" on public.home_page for select using (true);
create policy "inicio: editor edita" on public.home_page
  for update to authenticated using ((select public.can_edit_content())) with check ((select public.can_edit_content()));

create policy "secciones: lectura pública" on public.home_sections
  for select using (is_visible or (select public.can_edit_content()));
create policy "secciones: editor crea" on public.home_sections
  for insert to authenticated with check ((select public.can_edit_content()));
create policy "secciones: editor edita" on public.home_sections
  for update to authenticated using ((select public.can_edit_content())) with check ((select public.can_edit_content()));
create policy "secciones: editor borra" on public.home_sections
  for delete to authenticated using ((select public.can_edit_content()));

create policy "agenda: lectura pública" on public.events
  for select using (is_visible or (select public.can_edit_content()));
create policy "agenda: editor crea" on public.events
  for insert to authenticated with check ((select public.can_edit_content()));
create policy "agenda: editor edita" on public.events
  for update to authenticated using ((select public.can_edit_content())) with check ((select public.can_edit_content()));
create policy "agenda: editor borra" on public.events
  for delete to authenticated using ((select public.can_edit_content()));

revoke all on public.home_page, public.home_sections, public.events from anon, authenticated;
grant select on public.home_page, public.home_sections, public.events to anon;
grant select, update on public.home_page to authenticated;
grant select, insert, update, delete on public.home_sections, public.events to authenticated;
grant all on public.home_page, public.home_sections, public.events to service_role;

-- Fotos de la portada y la agenda: se ven por su URL pública; solo quien las edita las sube o borra.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('content-images', 'content-images', true, 4194304, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy "content-images: editor lista" on storage.objects
  for select to authenticated using (bucket_id = 'content-images' and (select public.can_edit_content()));
create policy "content-images: editor sube" on storage.objects
  for insert to authenticated with check (bucket_id = 'content-images' and (select public.can_edit_content()));
create policy "content-images: editor borra" on storage.objects
  for delete to authenticated using (bucket_id = 'content-images' and (select public.can_edit_content()));
