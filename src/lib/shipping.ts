import { euros } from "@/lib/format";

/** Tarifa de envío (precios con IVA incluido). freeFromCents null = nunca gratis por importe. */
export type ShippingRate = { name: string; priceCents: number; freeFromCents: number | null };

/**
 * Gastos de envío de un pedido: se cobra UN solo envío, el más caro de los
 * productos que lleva. Cada tarifa pasa a gratis si el subtotal del pedido
 * llega a su importe. Lo usan el carrito (para enseñarlo) y el checkout (para cobrarlo).
 */
export function orderShipping(rates: ShippingRate[], subtotalCents: number) {
  let cents = 0;
  let applied: ShippingRate | null = null;
  for (const r of rates) {
    const cost = r.freeFromCents !== null && subtotalCents >= r.freeFromCents ? 0 : r.priceCents;
    if (cost > cents) {
      cents = cost;
      applied = r;
    }
  }
  return { cents, applied };
}

/** "4,95 €, gratis desde 60,00 €" */
export function rateText(r: ShippingRate) {
  if (r.priceCents === 0) return "gratis";
  return euros(r.priceCents) + (r.freeFromCents !== null ? `, gratis desde ${euros(r.freeFromCents)}` : "");
}
