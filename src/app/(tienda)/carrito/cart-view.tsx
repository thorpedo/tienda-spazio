"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useCart } from "@/components/cart";
import { euros } from "@/lib/format";
import { orderShipping } from "@/lib/shipping";
import { includedTax } from "@/lib/tax";
import { TaxRows } from "@/components/order-totals";
import { placeOrder, type CheckoutState } from "./actions";
import { quoteCart, type CartQuote } from "./quote";

type Methods = { card: boolean; bizum: boolean; manual: boolean; testMode: boolean };

const METHOD_TEXT = {
  card: ["Tarjeta", "Visa, Mastercard, Apple Pay o Google Pay, en la página segura del banco"],
  bizum: ["Bizum", "Con tu móvil, en la página segura del banco"],
  manual: ["Transferencia bancaria", "Te enviaremos los datos para pagar"],
} as const;

export function CartView({ email, methods }: { email: string; methods: Methods }) {
  const offered = (["card", "bizum", "manual"] as const).filter((m) => methods[m]);
  const { lines, setQty } = useCart();
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrder, {});

  // Precios y envío vigentes; se vuelven a pedir si cambian los artículos o si el checkout devuelve un error
  const ids = lines.map((l) => l.variantId).sort().join(",");
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [quoteFailed, setQuoteFailed] = useState(false);
  useEffect(() => {
    if (!ids) return;
    let stale = false;
    quoteCart(ids.split(","))
      .catch(() => null)
      .then((q) => {
        if (stale) return;
        setQuote(q);
        setQuoteFailed(!q);
      });
    return () => {
      stale = true;
    };
  }, [ids, state]);

  const price = (l: { variantId: string; priceCents: number }) => quote?.[l.variantId]?.priceCents ?? l.priceCents;
  const subtotal = lines.reduce((s, l) => s + price(l) * l.quantity, 0);
  const { cents: shipping, applied } = orderShipping(lines.flatMap((l) => quote?.[l.variantId]?.rate ?? []), subtotal);
  const total = subtotal + shipping;
  const tax = includedTax(lines.map((l) => ({ cents: price(l) * l.quantity, taxRate: quote?.[l.variantId]?.taxRate ?? 21 })), shipping);

  if (!lines.length) {
    return (
      <div className="py-20 text-center text-sm">
        <p className="mb-4 text-stone-500">Tu carrito está vacío.</p>
        <Link href="/tienda" className="underline">Seguir comprando</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-10 md:grid-cols-5 md:gap-12">
      <section className="md:col-span-3">
        <h1 className="h1 mb-6">Carrito</h1>
        <ul className="divide-y divide-line border-y border-line">
          {lines.map((l) => (
            <li key={l.variantId} className="flex gap-3 py-4 sm:gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {l.image ? <img src={l.image} alt="" className="h-24 w-20 object-cover" /> : <div className="h-24 w-20 bg-mist" />}
              <div className="min-w-0 flex-1 text-sm">
                <Link href={`/producto/${l.slug}`} className="hover:underline">{l.productName}</Link>
                <p className="text-stone-500">{l.options}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button className="btn-ghost h-8 w-8 px-0 py-0" onClick={() => setQty(l.variantId, l.quantity - 1)} aria-label="Quitar una unidad">−</button>
                  <span>{l.quantity}</span>
                  <button className="btn-ghost h-8 w-8 px-0 py-0" onClick={() => setQty(l.variantId, l.quantity + 1)} aria-label="Añadir una unidad">+</button>
                  <button className="ml-4 text-xs text-stone-500 underline" onClick={() => setQty(l.variantId, 0)}>Quitar</button>
                </div>
              </div>
              <p className="shrink-0 text-sm">{euros(price(l) * l.quantity)}</p>
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid grid-cols-2 gap-1 text-sm">
          <dt className="text-stone-500">Subtotal</dt><dd className="text-right">{euros(subtotal)}</dd>
          <dt className="text-stone-500">{!applied ? "Envío" : /env[ií]o/i.test(applied.name) ? applied.name : `Envío (${applied.name})`}</dt>
          <dd className="text-right">{!quote ? (quoteFailed ? "No disponible" : "Calculando…") : shipping ? euros(shipping) : "Gratis"}</dd>
          <dt className="font-medium">Total (IVA incl.)</dt><dd className="text-right font-medium">{quote ? euros(total) : "…"}</dd>
          {quote && <TaxRows taxCents={tax} totalCents={total} />}
        </dl>
        {applied && applied.freeFromCents !== null && <p className="mt-2 text-xs text-stone-500">Envío gratis a partir de {euros(applied.freeFromCents)}.</p>}
        {quoteFailed && <p className="mt-2 text-sm text-red-700">No se han podido calcular los gastos de envío. Recarga la página.</p>}
      </section>

      <form action={action} className="space-y-3 md:col-span-2">
        <h2 className="h2">Datos de envío</h2>
        <input type="hidden" name="cart" value={JSON.stringify(lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })))} />
        <input type="hidden" name="expected_total" value={quote ? total : ""} />
        <input className="input" name="email" maxLength={254} type="email" placeholder="Email" defaultValue={email} required />
        <input className="input" name="name" maxLength={120} placeholder="Nombre y apellidos" required />
        <input className="input" name="line1" maxLength={200} placeholder="Dirección" required />
        <input className="input" name="line2" maxLength={200} placeholder="Piso, puerta… (opcional)" />
        <div className="grid grid-cols-2 gap-3">
          <input className="input" name="postal_code" maxLength={5} inputMode="numeric" pattern="\d{5}" placeholder="Código postal" required />
          <input className="input" name="city" maxLength={100} placeholder="Ciudad" required />
        </div>
        <input className="input" name="province" maxLength={100} placeholder="Provincia" />
        <input className="input" name="phone" maxLength={20} placeholder="Teléfono" />
        <fieldset className="space-y-2 pt-2">
          <legend className="h2 mb-2">Forma de pago</legend>
          {offered.map((m, i) => (
            <label key={m} className="flex cursor-pointer items-start gap-2 border border-line p-3 text-sm has-[:checked]:border-stone-900">
              <input type="radio" name="payment_method" value={m} defaultChecked={i === 0} required className="mt-0.5" />
              <span>
                <span className="block font-medium">{METHOD_TEXT[m][0]}</span>
                <span className="block text-xs text-stone-500">{METHOD_TEXT[m][1]}</span>
              </span>
            </label>
          ))}
          {methods.testMode && (methods.card || methods.bizum) && (
            <p className="text-xs text-amber-700">Pago con tarjeta en modo pruebas: no se cobrará nada real.</p>
          )}
        </fieldset>
        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
        <label className="flex items-start gap-2 text-xs text-stone-600">
          <input type="checkbox" name="accept_terms" value="1" required className="mt-0.5" />
          <span>
            He leído y acepto los{" "}
            <Link href="/terminos" target="_blank" className="underline">términos y condiciones</Link>, incluida la
            información sobre el derecho de desistimiento.
          </span>
        </label>
        <button className="btn w-full py-3" disabled={pending || !quote}>{pending ? "Enviando…" : "Pedido con obligación de pago"}</button>
        {!email && <p className="text-xs text-stone-500"><Link href="/login?next=/carrito" className="underline">Entra o crea una cuenta</Link> para seguir tus pedidos y pedir devoluciones.</p>}
      </form>
    </div>
  );
}
