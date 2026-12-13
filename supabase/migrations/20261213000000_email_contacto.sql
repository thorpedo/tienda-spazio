-- Datos públicos del titular para el aviso legal (LSSI art. 10)
alter table public.store_settings
  add column if not exists contact_email text
  check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

alter table public.store_settings
  add column if not exists contact_phone text,
  add column if not exists holder_type text not null default 'sociedad'
    check (holder_type in ('sociedad', 'autonomo')),
  add column if not exists registry_info text,       -- Registro Mercantil, tomo, folio, hoja
  add column if not exists jurisdiction_city text;   -- ciudad de los juzgados
