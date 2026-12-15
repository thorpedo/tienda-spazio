import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { euros, fecha, label, optionsLabel } from "@/lib/format";
import { addNote, cancelOrder, markPaid, setRefundStatus, setStatus } from "../actions";
import { RefundForm } from "../../_components/refund-form";

export const metadata = { title: "Pedido" };

const ATTEMPT_STATUS: Record<string, string> = {
  pending: "Sin terminar",
  authorized: "Cobrado",
  denied: "Denegado",
  refunded_auto: "Devuelto automáticamente",
};

type Address = { name?: string; line1?: string; line2?: string; city?: string; postal_code?: string; province?: string; country?: string; phone?: string };

export default async function OrderDetail({ params, searchParams }: PageProps<"/admin/pedidos/[id]">) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const { id } = await params;
  const sp = await (searchParams as SP);
  const supabase = await createClient();
  const { data: o } = await supabase
    .from("orders")
    .select("*, order_items(*), order_events(*), refunds(*), returns(id, number, status, created_at), incidents(id, subject, status, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!o) notFound();
  // Intentos de cobro por TPV (consulta aparte: si falta la migración, el pedido se ve igual)
  const { data: attempts } = await supabase
    .from("payment_attempts")
    .select("id, tpv_order, method, test_mode, amount_cents, status, response_code, authorization_code, created_at")
    .eq("order_id", id)
    .order("created_at", { ascending: false });

  const self = `/admin/pedidos/${id}`;
  const addr = (o.shipping_address ?? {}) as Address;
  const events = [...(o.order_events ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const refundable = o.total_cents - o.refunded_cents;

  return (
    <div className="max-w-6xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/admin/pedidos" className="text-xs text-stone-500 underline">← Pedidos</Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="h1">Pedido #{o.number}</h1>
        <Badge group="order_status" value={o.status} />
        {o.payment_status !== "paid" && <Badge group="payment_status" value={o.payment_status} />}
        <span className="text-sm text-stone-500">{fecha(o.created_at)}</span>
        {!["unpaid", "failed"].includes(o.payment_status) && (
          <a href={`/cuenta/pedidos/${id}/recibo`} className="btn-ghost ml-auto" download>
            {o.invoice_number ? `Factura ${o.invoice_number}` : "Recibo PDF"}
          </a>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-0">
            <table className="table">
              <thead><tr><th>Artículo</th><th>SKU</th><th>Precio</th><th>Uds.</th><th>Total</th></tr></thead>
              <tbody>
                {(o.order_items ?? []).map((it: { id: string; product_name: string; options: Record<string, string>; sku: string; unit_price_cents: number; quantity: number; total_cents: number }) => (
                  <tr key={it.id}>
                    <td>{it.product_name}<div className="text-xs text-stone-500">{optionsLabel(it.options)}</div></td>
                    <td className="font-mono text-xs">{it.sku}</td>
                    <td>{euros(it.unit_price_cents)}</td>
                    <td>{it.quantity}</td>
                    <td>{euros(it.total_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="grid grid-cols-2 gap-1 p-4 text-sm">
              <dt className="text-stone-500">Subtotal</dt><dd className="text-right">{euros(o.subtotal_cents)}</dd>
              <dt className="text-stone-500">Envío</dt><dd className="text-right">{euros(o.shipping_cents)}</dd>
              {o.discount_cents > 0 && (<><dt className="text-stone-500">Descuento</dt><dd className="text-right">−{euros(o.discount_cents)}</dd></>)}
              <dt className="font-medium">Total</dt><dd className="text-right font-medium">{euros(o.total_cents)}</dd>
              <dt className="text-stone-500">IVA incluido</dt><dd className="text-right text-stone-500">{euros(o.tax_cents)}</dd>
              {o.refunded_cents > 0 && (<><dt className="text-red-700">Reembolsado</dt><dd className="text-right text-red-700">−{euros(o.refunded_cents)}</dd></>)}
            </dl>
          </section>

          <section className="card space-y-4">
            <h2 className="h2">Acciones</h2>
            {o.status === "pending" && (
              <form action={markPaid.bind(null, id)} className="flex flex-wrap gap-2">
                <input className="input" name="reference" placeholder="Referencia del pago (opcional)" />
                <button className="btn whitespace-nowrap">Marcar como pagado</button>
              </form>
            )}
            {["paid", "processing"].includes(o.status) && (
              <div className="flex flex-wrap gap-2">
                {o.status === "paid" && (
                  <form action={setStatus.bind(null, id)}>
                    <input type="hidden" name="status" value="processing" />
                    <button className="btn-ghost">Pasar a preparando</button>
                  </form>
                )}
                <form action={setStatus.bind(null, id)} className="flex flex-1 flex-wrap gap-2">
                  <input type="hidden" name="status" value="shipped" />
                  <input className="input" name="carrier" placeholder="Transportista" />
                  <input className="input" name="tracking_number" placeholder="Nº de seguimiento" />
                  <button className="btn whitespace-nowrap">Marcar enviado</button>
                </form>
              </div>
            )}
            {o.status === "shipped" && (
              <form action={setStatus.bind(null, id)}>
                <input type="hidden" name="status" value="delivered" />
                <button className="btn">Marcar entregado</button>
              </form>
            )}
            {["pending", "paid", "processing"].includes(o.status) && (
              <form action={cancelOrder.bind(null, id)} className="flex flex-wrap gap-2 border-t border-line pt-4">
                <input className="input" name="reason" placeholder="Motivo de la cancelación" />
                <button className="btn-danger whitespace-nowrap">Cancelar pedido</button>
              </form>
            )}
            {["delivered", "cancelled"].includes(o.status) && <p className="text-sm text-stone-500">Pedido cerrado. La postventa se gestiona en devoluciones, reembolsos e incidencias.</p>}
          </section>

          <section className="card">
            <h2 className="h2">Historial</h2>
            <form action={addNote.bind(null, id)} className="mb-4 flex flex-wrap gap-2">
              <input className="input" name="message" placeholder="Añadir nota interna" />
              <button className="btn-ghost">Añadir</button>
            </form>
            <ul className="space-y-2 text-sm">
              {events.map((e: { id: string; created_at: string; type: string; message: string }) => (
                <li key={e.id} className="flex gap-3">
                  <span className="w-28 shrink-0 text-stone-500">{fecha(e.created_at)}</span>
                  <span>{e.message}</span>
                </li>
              ))}
              <li className="flex gap-3"><span className="w-28 shrink-0 text-stone-500">{fecha(o.created_at)}</span><span>Pedido creado</span></li>
            </ul>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card text-sm">
            <h2 className="h2">Cliente y envío</h2>
            <p>{o.email}</p>
            <p className="mt-2 whitespace-pre-line text-stone-700">
              {[addr.name, addr.line1, addr.line2, [addr.postal_code, addr.city].filter(Boolean).join(" "), addr.province, addr.country, addr.phone].filter(Boolean).join("\n")}
            </p>
            {o.tracking_number && <p className="mt-2">Seguimiento: {o.carrier} {o.tracking_number}</p>}
            {o.payment_reference && <p className="mt-2 text-xs text-stone-500">Pago: {o.payment_provider} {o.payment_reference}</p>}
          </section>

          {attempts && attempts.length > 0 && (
            <section className="card text-sm">
              <h2 className="h2">Cobros por TPV</h2>
              <ul className="space-y-2">
                {attempts.map((a) => (
                  <li key={a.id} className="flex flex-wrap justify-between gap-x-3 text-xs">
                    <span className="font-mono">{a.tpv_order}</span>
                    <span>{a.method === "bizum" ? "Bizum" : "Tarjeta"}{a.test_mode ? " · pruebas" : ""}</span>
                    <span className={a.status === "authorized" ? "text-emerald-700" : a.status === "pending" ? "text-stone-500" : "text-red-700"}>
                      {ATTEMPT_STATUS[a.status] ?? a.status}
                      {a.response_code ? ` (${a.response_code})` : ""}
                    </span>
                    <span className="w-full text-stone-500">{fecha(a.created_at)} · {euros(a.amount_cents)}{a.authorization_code ? ` · aut. ${a.authorization_code}` : ""}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card text-sm">
            <h2 className="h2">Postventa</h2>
            {(o.returns ?? []).map((r: { id: string; number: string; status: string }) => (
              <p key={r.id} className="flex justify-between"><Link className="underline" href={`/admin/devoluciones/${r.id}`}>{r.number}</Link><Badge group="return_status" value={r.status} /></p>
            ))}
            {(o.incidents ?? []).map((i: { id: string; subject: string; status: string }) => (
              <p key={i.id} className="flex justify-between"><Link className="underline" href={`/admin/incidencias/${i.id}`}>{i.subject}</Link><Badge group="incident_status" value={i.status} /></p>
            ))}
            {!o.returns?.length && !o.incidents?.length && <p className="text-stone-500">Sin devoluciones ni incidencias.</p>}
            <Link href={`/admin/incidencias/nueva?pedido=${id}`} className="btn-ghost mt-3">Abrir incidencia</Link>
          </section>

          <section className="card text-sm">
            <h2 className="h2">Reembolsos</h2>
            {(o.refunds ?? []).map((r: { id: string; amount_cents: number; method: string; status: string; created_at: string }) => (
              <div key={r.id} className="mb-2 flex items-center justify-between gap-2">
                <span>{euros(r.amount_cents)} · {label("refund_method", r.method)}</span>
                {r.status === "pending" ? (
                  <form action={setRefundStatus.bind(null, r.id, self)} className="flex gap-1">
                    <select name="status" className="input py-1 text-xs" defaultValue="succeeded">
                      <option value="succeeded">Hecho</option><option value="failed">Fallido</option>
                    </select>
                    <button className="btn-ghost text-xs">OK</button>
                  </form>
                ) : (
                  <Badge group="refund_status" value={r.status} />
                )}
              </div>
            ))}
            {o.payment_status !== "unpaid" && refundable > 0 ? (
              <div className="mt-3 border-t border-line pt-3">
                <RefundForm orderId={id} returnTo={self} suggestedCents={refundable} />
              </div>
            ) : (
              !o.refunds?.length && <p className="text-stone-500">Nada que reembolsar.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
