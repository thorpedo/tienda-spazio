import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { EnumSelect } from "@/components/select";
import { euros, fecha, label, optionsLabel } from "@/lib/format";
import { receiveReturn, saveReturnDetails, setItemCondition, setReturnStatus } from "../actions";
import { RefundForm } from "../../_components/refund-form";

export const metadata = { title: "Devolución" };

type Item = {
  id: string; quantity: number; reason: string; reason_detail: string | null; condition: string; restocked: boolean;
  order_items: { product_name: string; sku: string; options: Record<string, string>; unit_price_cents: number };
};

export default async function ReturnDetail({ params, searchParams }: PageProps<"/admin/devoluciones/[id]">) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const { id } = await params;
  const sp = await (searchParams as SP);
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("returns")
    .select("*, orders(id, number, email, total_cents, refunded_cents, payment_status), return_items(*, order_items(product_name, sku, options, unit_price_cents)), refunds(id, amount_cents, status, method, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  // La nota interna vive en una tabla solo para el equipo (el cliente no puede leerla)
  const { data: privateNote } = await supabase.from("return_internal_notes").select("note").eq("return_id", id).maybeSingle();

  const order = r.orders as { id: string; number: number; email: string; total_cents: number; refunded_cents: number; payment_status: string };
  const items = (r.return_items ?? []) as Item[];
  const itemsValue = items.reduce((s, i) => s + i.quantity * i.order_items.unit_price_cents, 0);
  const alreadyRefunded = (r.refunds ?? []).filter((x: { status: string }) => x.status !== "failed").reduce((s: number, x: { amount_cents: number }) => s + x.amount_cents, 0);
  const suggested = Math.max(0, Math.min(itemsValue - alreadyRefunded, order.total_cents - order.refunded_cents));
  const self = `/admin/devoluciones/${id}`;
  const editable = ["requested", "approved"].includes(r.status);

  return (
    <div className="max-w-6xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/admin/devoluciones" className="text-xs text-stone-500 underline">← Devoluciones</Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="h1">{r.number}</h1>
        <Badge group="return_status" value={r.status} />
        <span className="text-sm text-stone-500">
          Pedido <Link className="underline" href={`/admin/pedidos/${order.id}`}>#{order.number}</Link> · {order.email} · {fecha(r.created_at)}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-0">
            <table className="table">
              <thead><tr><th>Artículo</th><th>Uds.</th><th>Motivo</th><th>Estado de la prenda</th></tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td>
                      {it.order_items.product_name}
                      <div className="text-xs text-stone-500">{it.order_items.sku} {optionsLabel(it.order_items.options)} · {euros(it.order_items.unit_price_cents)}</div>
                    </td>
                    <td>{it.quantity}</td>
                    <td>{label("return_reason", it.reason)}{it.reason_detail && <div className="text-xs text-stone-500">{it.reason_detail}</div>}</td>
                    <td>
                      {it.restocked || !editable ? (
                        <span className="flex items-center gap-2"><Badge group="item_condition" value={it.condition} />{it.restocked && <span className="text-xs text-stone-500">repuesto en stock</span>}</span>
                      ) : (
                        <form action={setItemCondition.bind(null, id, it.id)} className="flex gap-1">
                          <EnumSelect group="item_condition" name="condition" defaultValue={it.condition} className="input py-1 text-xs" />
                          <button className="btn-ghost text-xs">OK</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {r.customer_note && <p className="p-4 text-sm"><span className="label">Comentario del cliente</span>{r.customer_note}</p>}
          </section>

          <section className="card space-y-3">
            <h2 className="h2">Siguiente paso</h2>
            {r.status === "requested" && (
              <div className="flex flex-wrap gap-2">
                <form action={setReturnStatus.bind(null, id)}><input type="hidden" name="status" value="approved" /><button className="btn">Aprobar</button></form>
                <form action={setReturnStatus.bind(null, id)}><input type="hidden" name="status" value="rejected" /><button className="btn-danger">Rechazar</button></form>
              </div>
            )}
            {r.status === "approved" && (
              <>
                <p className="text-sm text-stone-600">Cuando llegue el paquete, revisa cada prenda (revendible o dañada) y recepciona. Lo revendible vuelve al stock automáticamente.</p>
                <div className="flex flex-wrap gap-2">
                  <form action={receiveReturn.bind(null, id)}><button className="btn">Recepcionar devolución</button></form>
                  <form action={setReturnStatus.bind(null, id)}><input type="hidden" name="status" value="rejected" /><button className="btn-danger">Rechazar</button></form>
                </div>
              </>
            )}
            {["received", "refunded", "rejected"].includes(r.status) && (
              <form action={setReturnStatus.bind(null, id)}><input type="hidden" name="status" value="closed" /><button className="btn-ghost">Cerrar devolución</button></form>
            )}
            {r.status === "closed" && <p className="text-sm text-stone-500">Cerrada el {fecha(r.closed_at)}.</p>}
          </section>

          <form action={saveReturnDetails.bind(null, id)} className="card space-y-3">
            <h2 className="h2">Datos internos</h2>
            <div><span className="label">Seguimiento del envío de vuelta</span><input className="input" name="return_tracking" defaultValue={r.return_tracking ?? ""} /></div>
            <div><span className="label">Nota interna</span><textarea className="input" name="internal_note" defaultValue={privateNote?.note ?? ""} /></div>
            <button className="btn-ghost">Guardar</button>
          </form>
        </div>

        <section className="card h-fit text-sm">
          <h2 className="h2">Reembolso</h2>
          <p className="mb-2">Valor de lo devuelto: {euros(itemsValue)}</p>
          {(r.refunds ?? []).map((x: { id: string; amount_cents: number; status: string; method: string }) => (
            <p key={x.id} className="mb-1 flex justify-between"><span>{euros(x.amount_cents)} · {label("refund_method", x.method)}</span><Badge group="refund_status" value={x.status} /></p>
          ))}
          {["received", "approved"].includes(r.status) && suggested > 0 && order.payment_status !== "unpaid" ? (
            <div className="mt-3 border-t border-line pt-3">
              <RefundForm orderId={order.id} returnId={id} returnTo={self} suggestedCents={suggested} />
            </div>
          ) : (
            <p className="text-stone-500">{r.status === "requested" ? "Aprueba la devolución para poder reembolsar." : suggested <= 0 ? "Ya está reembolsada." : ""}</p>
          )}
        </section>
      </div>
    </div>
  );
}
