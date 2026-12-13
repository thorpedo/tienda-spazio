import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { euros, fecha, label } from "@/lib/format";
import { setRefundStatus } from "../pedidos/actions";

export const metadata = { title: "Reembolsos" };

export default async function RefundsPage({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("refunds")
    .select("id, amount_cents, method, status, reason, provider_reference, created_at, orders(id, number, email), returns(id, number)")
    .order("created_at", { ascending: false })
    .limit(200);
  const pendingTotal = (rows ?? []).filter((r) => r.status === "pending").reduce((s, r) => s + r.amount_cents, 0);

  return (
    <div>
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-2">Reembolsos</h1>
      <p className="mb-6 text-sm text-stone-500">Pendientes de devolver: {euros(pendingTotal)}. Los reembolsos se crean desde el pedido o la devolución.</p>
      <div className="card p-0">
        <table className="table">
          <thead><tr><th>Fecha</th><th>Pedido</th><th>Devolución</th><th>Importe</th><th>Método</th><th>Motivo / ref.</th><th>Estado</th></tr></thead>
          <tbody>
            {(rows ?? []).map((r) => {
              const o = r.orders as unknown as { id: string; number: number; email: string };
              const ret = r.returns as unknown as { id: string; number: string } | null;
              return (
                <tr key={r.id}>
                  <td>{fecha(r.created_at)}</td>
                  <td><Link className="underline" href={`/admin/pedidos/${o.id}`}>#{o.number}</Link><div className="text-xs text-stone-500">{o.email}</div></td>
                  <td>{ret ? <Link className="underline" href={`/admin/devoluciones/${ret.id}`}>{ret.number}</Link> : "—"}</td>
                  <td>{euros(r.amount_cents)}</td>
                  <td>{label("refund_method", r.method)}</td>
                  <td className="text-xs">{r.reason}<div className="text-stone-500">{r.provider_reference}</div></td>
                  <td>
                    {r.status === "pending" ? (
                      <form action={setRefundStatus.bind(null, r.id, "/admin/reembolsos")} className="flex gap-1">
                        <select name="status" className="input py-1 text-xs" defaultValue="succeeded">
                          <option value="succeeded">Hecho</option><option value="failed">Fallido</option>
                        </select>
                        <button className="btn-ghost text-xs">OK</button>
                      </form>
                    ) : (
                      <Badge group="refund_status" value={r.status} />
                    )}
                  </td>
                </tr>
              );
            })}
            {!rows?.length && <tr><td colSpan={7} className="text-stone-500">No hay reembolsos.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
