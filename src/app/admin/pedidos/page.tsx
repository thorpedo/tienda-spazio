import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { EnumSelect } from "@/components/select";
import { euros, fecha } from "@/lib/format";

export const metadata = { title: "Pedidos" };

export default async function OrdersPage({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const estado = typeof sp.estado === "string" ? sp.estado : "";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const supabase = await createClient();

  let query = supabase
    .from("orders")
    .select("id, number, email, status, payment_status, total_cents, refunded_cents, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (estado) query = query.eq("status", estado);
  if (q) query = /^\d+$/.test(q) ? query.eq("number", Number(q)) : query.ilike("email", `%${q}%`);
  const { data: orders } = await query;

  return (
    <div>
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6">Pedidos</h1>
      <form className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" name="q" defaultValue={q} placeholder="Nº de pedido o email" />
        <EnumSelect group="order_status" name="estado" defaultValue={estado} includeEmpty="Todos" className="input max-w-48" />
        <button className="btn-ghost">Filtrar</button>
      </form>
      <div className="card p-0">
        <table className="table">
          <thead>
            <tr><th>Nº</th><th>Fecha</th><th>Cliente</th><th>Estado</th><th>Pago</th><th>Total</th></tr>
          </thead>
          <tbody>
            {(orders ?? []).map((o) => (
              <tr key={o.id}>
                <td><Link href={`/admin/pedidos/${o.id}`} className="underline">#{o.number}</Link></td>
                <td>{fecha(o.created_at)}</td>
                <td>{o.email}</td>
                <td><Badge group="order_status" value={o.status} /></td>
                <td><Badge group="payment_status" value={o.payment_status} /></td>
                <td>
                  {euros(o.total_cents)}
                  {o.refunded_cents > 0 && <div className="text-xs text-red-700">−{euros(o.refunded_cents)}</div>}
                </td>
              </tr>
            ))}
            {!orders?.length && <tr><td colSpan={6} className="text-stone-500">No hay pedidos.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
