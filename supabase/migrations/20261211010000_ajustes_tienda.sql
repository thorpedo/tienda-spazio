-- =====================================================================
-- Ajustes de la tienda (nombre y logo)
-- =====================================================================
create table public.store_settings (
  id         boolean primary key default true check (id),   -- una sola fila
  store_name text not null default 'Spazio en Blanco',
  logo_path  text,                                           -- ruta en el bucket "branding"
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (true) on conflict do nothing;
create trigger store_settings_updated_at before update on public.store_settings
  for each row execute function public.set_updated_at();

alter table public.store_settings enable row level security;
create policy "ajustes: lectura pública" on public.store_settings for select using (true);
create policy "ajustes: admin edita" on public.store_settings
  for update using (public.is_admin()) with check (public.is_admin());

-- Bucket público para el logo; solo administradores suben o borran
insert into storage.buckets (id, name, public)
values ('branding', 'branding', true)
on conflict (id) do nothing;

create policy "branding: lectura pública" on storage.objects
  for select using (bucket_id = 'branding');
create policy "branding: admin sube" on storage.objects
  for insert with check (bucket_id = 'branding' and public.is_admin());
create policy "branding: admin edita" on storage.objects
  for update using (bucket_id = 'branding' and public.is_admin());
create policy "branding: admin borra" on storage.objects
  for delete using (bucket_id = 'branding' and public.is_admin());
