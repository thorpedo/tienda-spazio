import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ShippingRate } from "@/lib/shipping";

export type ShippingType = ShippingRate & { id: string; isDefault: boolean };

/** Tipos de envío, con el predeterminado primero. Lanza un error si no se pueden leer: nunca inventamos el precio. */
export async function loadShippingTypes(db: SupabaseClient): Promise<ShippingType[]> {
  const [types, settings] = await Promise.all([
    db.from("shipping_types").select("id, name, price_cents, free_from_cents").order("name"),
    db.from("store_settings").select("default_shipping_type_id").maybeSingle(),
  ]);
  const error = types.error ?? settings.error;
  if (error) throw new Error(`No se pudieron leer los tipos de envío: ${error.message}`);
  const defaultId = settings.data?.default_shipping_type_id;
  const list = (types.data ?? []).map((t) => ({
    id: t.id as string,
    name: t.name as string,
    priceCents: t.price_cents as number,
    freeFromCents: t.free_from_cents as number | null,
    isDefault: t.id === defaultId,
  }));
  if (!list.some((t) => t.isDefault)) throw new Error("Falta el tipo de envío predeterminado");
  return list.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/** Tarifa de un producto: la suya o, si no tiene, la predeterminada. */
export function rateFor(types: ShippingType[], shippingTypeId: string | null): ShippingType {
  return types.find((t) => t.id === shippingTypeId) ?? types.find((t) => t.isDefault)!;
}
