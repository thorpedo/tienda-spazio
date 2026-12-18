import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { EnumSelect } from "@/components/select";
import { euros, fecha, optionsLabel } from "@/lib/format";
import { openIncident, requestReturn } from "../../actions";
import { NO_INDEX } from "@/lib/seo";

export const metadata = { title: "Pedido", robots: NO_INDEX };

type Item = { id: string; product_name: string; options: Record<string, string>; quantity: number; unit_price_cents: number; total_cents: number };

export default async function CustomerOrder({ params, searchParams }: PageProps<"/cuenta/pedidos/[id]">) {
  const { id } = await params;
  const sp = await (searchParams as SP);
  const supabase = await createClient();
  const { data: o } = await supabase
    .from("orders")
    .select("*, order_items(*), returns(id, number, status, created_at, return_items(order_item_id, quantity)), refunds(amount_cents, status, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!o) notFound();

  const items = (o.order_items ?? []) as Item[];
  const returned = new Map<string, number>();
  for (const r of o.returns ?? []) {
    if (r.status === "rejected") continue;
    for (const ri of r.return_items ?? []) returned.set(ri.order_item_id, (returned.get(ri.order_item_id) ?? 0) + ri.quantity);
  }
  const canReturn = ["shipped", "delivered"].includes(o.status) && items.some((i) => i.quantity - (returned.get(i.id) ?? 0) > 0);

  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/cuenta" className="text-xs text-stone-500 underline">← Mi cuenta</Link>
      <div className="mb-6 flex items-center gap-3">
        <h1 className="h1">Pedido #{o.number}</h1>
        <Badge group="order_status" value={o.status} />
        {!["unpaid", "failed"].includes(o.payment_status) && (
          <a href={`/cuenta/pedidos/${id}/recibo`} className="btn-ghost ml-auto" download>
            {o.invoice_number ? "Descargar factura (PDF)" : "Descargar recibo (PDF)"}
          </a>
        )}
      </div>
      <p className="mb-4 text-sm text-stone-500">
        {fecha(o.created_at)}
        {o.tracking_number && <> · Seguimiento: {o.carrier} {o.tracking_number}</>}
      </p>
      <ul className="mb-4 divide-y divide-line border-y border-line text-sm">
        {items.map((it) => (
          <li key={it.id} className="flex justify-between py-3">
            <span>{it.quantity} × {it.product_name} <span className="text-stone-500">{optionsLabel(it.options)}</span></span>
            <span>{euros(it.total_cents)}</span>
          </li>
        ))}
        <li className="flex justify-between py-3"><span>Envío</span><span>{euros(o.shipping_cents)}</span></li>
        <li className="flex justify-between py-3 font-medium"><span>Total</span><span>{euros(o.total_cents)}</span></li>
        {o.refunded_cents > 0 && <li className="flex justify-between py-3 text-emerald-700"><span>Reembolsado</span><span>{euros(o.refunded_cents)}</span></li>}
      </ul>

      {!!o.returns?.length && (
        <div className="mb-8 text-sm">
          <h2 className="h2">Devoluciones</h2>
          {o.returns.map((r: { id: string; number: string; status: string; created_at: string }) => (
            <p key={r.id} className="flex items-center gap-3">{r.number} <Badge group="return_status" value={r.status} /> <span className="text-stone-500">{fecha(r.created_at, false)}</span></p>
          ))}
        </div>
      )}

      {canReturn && (
        <details className="card mb-6">
          <summary className="cursor-pointer text-sm">Solicitar una devolución</summary>
          <form action={requestReturn.bind(null, id)} className="mt-4 space-y-4">
            {items.map((it) => {
              const left = it.quantity - (returned.get(it.id) ?? 0);
              if (left <= 0) return null;
              return (
                <div key={it.id} className="grid grid-cols-3 items-end gap-2 text-sm sm:grid-cols-6">
                  <span className="col-span-3 sm:col-span-2">{it.product_name} <span className="text-stone-500">{optionsLabel(it.options)}</span></span>
                  <div><span className="label">Uds.</span><input className="input" type="number" name={`qty_${it.id}`} min={0} max={left} defaultValue={0} /></div>
                  <div className="col-span-2 sm:col-span-3"><span className="label">Motivo</span><EnumSelect group="return_reason" name={`reason_${it.id}`} defaultValue="size" /></div>
                  <input type="hidden" name={`detail_${it.id}`} value="" />
                </div>
              );
            })}
            <textarea className="input" name="note" placeholder="¿Algo más que debamos saber?" />
            <button className="btn">Enviar solicitud</button>
          </form>
        </details>
      )}

      <details className="card">
        <summary className="cursor-pointer text-sm">¿Algún problema con este pedido?</summary>
        <form action={openIncident.bind(null, id)} className="mt-4 space-y-3">
          <EnumSelect group="incident_type" name="type" defaultValue="other" />
          <input className="input" name="subject" placeholder="Asunto" required />
          <textarea className="input min-h-28" name="body" placeholder="Cuéntanos qué ha pasado" required />
          <button className="btn">Enviar</button>
        </form>
      </details>
    </div>
  );
}
