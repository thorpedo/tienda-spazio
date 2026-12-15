import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { EnumSelect } from "@/components/select";
import { fecha, label } from "@/lib/format";

export const metadata = { title: "Incidencias" };

const PRIORITY_ORDER = { urgent: 0, high: 1, normal: 2, low: 3 } as Record<string, number>;

export default async function IncidentsPage({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const estado = typeof sp.estado === "string" ? sp.estado : "";
  const supabase = await createClient();
  let query = supabase
    .from("incidents")
    .select("id, subject, type, status, priority, email, created_at, updated_at, orders(id, number)")
    .order("created_at", { ascending: false })
    .limit(200);
  query = estado ? query.eq("status", estado) : query.not("status", "in", "(resolved,closed)");
  const { data } = await query;
  const rows = [...(data ?? [])].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  return (
    <div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Incidencias</h1>
        <Link href="/admin/incidencias/nueva" className="btn">Nueva incidencia</Link>
      </div>
      <form className="mb-4 flex flex-wrap gap-2">
        <EnumSelect group="incident_status" name="estado" defaultValue={estado} includeEmpty="Abiertas" className="input max-w-48" />
        <button className="btn-ghost">Filtrar</button>
      </form>
      <div className="card p-0">
        <table className="table">
          <thead><tr><th>Asunto</th><th>Tipo</th><th>Pedido</th><th>Cliente</th><th>Prioridad</th><th>Estado</th><th>Actualizada</th></tr></thead>
          <tbody>
            {rows.map((i) => {
              const o = i.orders as unknown as { id: string; number: number } | null;
              return (
                <tr key={i.id}>
                  <td><Link className="underline" href={`/admin/incidencias/${i.id}`}>{i.subject}</Link></td>
                  <td>{label("incident_type", i.type)}</td>
                  <td>{o ? <Link className="underline" href={`/admin/pedidos/${o.id}`}>#{o.number}</Link> : "—"}</td>
                  <td>{i.email}</td>
                  <td><Badge group="incident_priority" value={i.priority} /></td>
                  <td><Badge group="incident_status" value={i.status} /></td>
                  <td>{fecha(i.updated_at)}</td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={7} className="text-stone-500">No hay incidencias.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
