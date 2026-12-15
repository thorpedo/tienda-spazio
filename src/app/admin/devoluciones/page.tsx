import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { EnumSelect } from "@/components/select";
import { fecha } from "@/lib/format";

export const metadata = { title: "Devoluciones" };

export default async function ReturnsPage({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const estado = typeof sp.estado === "string" ? sp.estado : "";
  const supabase = await createClient();
  let query = supabase
    .from("returns")
    .select("id, number, status, created_at, orders(id, number, email), return_items(quantity)")
    .order("created_at", { ascending: false })
    .limit(100);
  query = estado ? query.eq("status", estado) : query.not("status", "in", "(closed,rejected)");
  const { data: rows } = await query;

  return (
    <div>
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6">Devoluciones</h1>
      <form className="mb-4 flex flex-wrap gap-2">
        <EnumSelect group="return_status" name="estado" defaultValue={estado} includeEmpty="Abiertas" className="input max-w-48" />
        <button className="btn-ghost">Filtrar</button>
      </form>
      <div className="card p-0">
        <table className="table">
          <thead><tr><th>RMA</th><th>Fecha</th><th>Pedido</th><th>Cliente</th><th>Uds.</th><th>Estado</th></tr></thead>
          <tbody>
            {(rows ?? []).map((r) => {
              const o = r.orders as unknown as { id: string; number: number; email: string } | null;
              return (
                <tr key={r.id}>
                  <td><Link className="underline" href={`/admin/devoluciones/${r.id}`}>{r.number}</Link></td>
                  <td>{fecha(r.created_at)}</td>
                  <td>{o && <Link className="underline" href={`/admin/pedidos/${o.id}`}>#{o.number}</Link>}</td>
                  <td>{o?.email}</td>
                  <td>{(r.return_items ?? []).reduce((s: number, i: { quantity: number }) => s + i.quantity, 0)}</td>
                  <td><Badge group="return_status" value={r.status} /></td>
                </tr>
              );
            })}
            {!rows?.length && <tr><td colSpan={6} className="text-stone-500">No hay devoluciones.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
