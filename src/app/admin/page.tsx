import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { euros, fecha } from "@/lib/format";
import { Badge } from "@/components/badge";

export default async function AdminHome({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const supabase = await createClient();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);

  const [pending, toShip, returns, incidents, lowStock, recent] = await Promise.all([
    count(supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["paid", "processing"])),
    count(supabase.from("returns").select("id", { count: "exact", head: true }).in("status", ["requested", "approved"])),
    count(supabase.from("incidents").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,closed)")),
    count(supabase.from("inventory_overview").select("variant_id", { count: "exact", head: true }).eq("low_stock", true)),
    supabase.from("orders").select("id, number, email, status, total_cents, created_at").order("created_at", { ascending: false }).limit(8),
  ]);

  const tiles = [
    ["Pendientes de pago", pending, "/admin/pedidos?estado=pending"],
    ["Por enviar", toShip, "/admin/pedidos?estado=paid"],
    ["Devoluciones abiertas", returns, "/admin/devoluciones"],
    ["Incidencias abiertas", incidents, "/admin/incidencias"],
    ["Variantes con poco stock", lowStock, "/admin/stock?bajo=1"],
  ] as const;

  return (
    <div>
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6">Resumen</h1>
      <div className="mb-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {tiles.map(([text, n, href]) => (
          <Link key={href} href={href} className="card hover:border-ink">
            <p className="text-3xl font-light">{n}</p>
            <p className="mt-1 text-xs uppercase tracking-wider text-stone-500">{text}</p>
          </Link>
        ))}
      </div>
      <h2 className="h2">Últimos pedidos</h2>
      <div className="card p-0">
        <table className="table">
          <thead>
            <tr><th>Nº</th><th>Cliente</th><th>Estado</th><th>Total</th><th>Fecha</th></tr>
          </thead>
          <tbody>
            {(recent.data ?? []).map((o) => (
              <tr key={o.id}>
                <td><Link className="underline" href={`/admin/pedidos/${o.id}`}>#{o.number}</Link></td>
                <td>{o.email}</td>
                <td><Badge group="order_status" value={o.status} /></td>
                <td>{euros(o.total_cents)}</td>
                <td>{fecha(o.created_at)}</td>
              </tr>
            ))}
            {!recent.data?.length && (
              <tr><td colSpan={5} className="text-stone-500">Todavía no hay pedidos.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
