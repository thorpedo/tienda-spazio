-- =====================================================================
-- Datos fiscales del emisor y numeración de facturas simplificadas
-- (RD 1619/2012, art. 7: número y serie, fecha, NIF y razón social
--  del emisor, descripción, tipo de IVA y total)
-- =====================================================================
alter table public.store_settings
  add column legal_name     text,              -- razón social o nombre y apellidos
  add column tax_id         text,              -- NIF / CIF
  add column fiscal_address text,              -- domicilio fiscal
  add column invoice_series text not null default 'FS';

alter table public.orders
  add column invoice_number text unique,
  add column invoiced_at    timestamptz;

create sequence public.invoice_number_seq start 1;

-- Asigna número de factura (una sola vez por pedido, correlativo)
create or replace function public.assign_invoice_number(p_order_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_number text; v_series text;
begin
  select invoice_number into v_number from public.orders where id = p_order_id for update;
  if v_number is not null then return v_number; end if;
  select invoice_series into v_series from public.store_settings limit 1;
  v_number := coalesce(v_series, 'FS') || '-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 5, '0');
  update public.orders set invoice_number = v_number, invoiced_at = now() where id = p_order_id;
  return v_number;
end $$;
revoke execute on function public.assign_invoice_number(uuid) from public, anon, authenticated;

-- mark_order_paid ahora también numera la factura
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

  perform public.assign_invoice_number(p_order_id);
  insert into public.order_events(order_id, type, message) values (p_order_id, 'status_change', 'Pedido pagado');
end $$;

-- Pedidos ya pagados antes de esta migración: se numeran por fecha de pago
do $$
declare r record;
begin
  for r in select id from public.orders
           where invoice_number is null and payment_status <> 'unpaid'
           order by paid_at nulls last, created_at loop
    perform public.assign_invoice_number(r.id);
  end loop;
end $$;
