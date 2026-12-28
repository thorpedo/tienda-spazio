"use server";

import { createClient } from "@/lib/supabase/server";
import { loadShippingTypes, rateFor } from "@/lib/shipping-types";
import type { ShippingRate } from "@/lib/shipping";
import { MAX_LINES, UUID_RE } from "./limits";

/** Precio, IVA y tarifa de envío actuales de cada variante. */
export type CartQuote = Record<string, { priceCents: number; taxRate: number; rate: ShippingRate }>;

/**
 * Datos vigentes para enseñar el total del carrito (que vive en el navegador y
 * puede ser de hace días). Las variantes que ya no se venden no aparecen.
 */
export async function quoteCart(variantIds: string[]): Promise<CartQuote | null> {
  if (!Array.isArray(variantIds) || variantIds.length > MAX_LINES) return null;
  const ids = variantIds.filter((id) => typeof id === "string" && UUID_RE.test(id));
  if (!ids.length) return {};
  try {
    const supabase = await createClient();
    const [types, { data, error }] = await Promise.all([
      loadShippingTypes(supabase),
      supabase
        .from("product_variants")
        .select("id, price_cents, products!inner(base_price_cents, tax_rate, shipping_type_id)")
        .in("id", ids)
        .eq("is_active", true)
        .eq("products.status", "active"),
    ]);
    if (error) throw error;
    return Object.fromEntries(
      data.map((v) => {
        const p = v.products as unknown as { base_price_cents: number; tax_rate: number; shipping_type_id: string | null };
        const { name, priceCents, freeFromCents } = rateFor(types, p.shipping_type_id);
        return [v.id, { priceCents: v.price_cents ?? p.base_price_cents, taxRate: Number(p.tax_rate), rate: { name, priceCents, freeFromCents } }];
      }),
    );
  } catch (e) {
    console.error("quoteCart", e);
    return null;
  }
}
