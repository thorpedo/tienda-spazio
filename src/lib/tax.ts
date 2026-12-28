/** IVA de los gastos de envío, en %. */
const SHIPPING_TAX_RATE = 21;

/** IVA contenido en un pedido (los precios ya lo llevan incluido). Lo usan el carrito y el checkout. */
export function includedTax(items: { cents: number; taxRate: number }[], shippingCents: number) {
  const all = [...items, { cents: shippingCents, taxRate: SHIPPING_TAX_RATE }];
  return Math.round(all.reduce((s, i) => s + (i.cents * i.taxRate) / (100 + i.taxRate), 0));
}
