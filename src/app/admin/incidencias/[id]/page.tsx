import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { EnumSelect } from "@/components/select";
import { fecha } from "@/lib/format";
import { requireStaff } from "@/lib/auth";
import { replyIncident, updateIncident } from "../actions";

export const metadata = { title: "Incidencia" };

export default async function IncidentDetail({ params, searchParams }: PageProps<"/admin/incidencias/[id]">) {
  const { id } = await params;
  const sp = await (searchParams as SP);
  const staff = await requireStaff();
  const supabase = await createClient();
  const { data: i } = await supabase
    .from("incidents")
    .select("*, orders(id, number), incident_messages(*)")
    .eq("id", id)
    .maybeSingle();
  if (!i) notFound();
  const order = i.orders as { id: string; number: number } | null;
  const messages = [...(i.incident_messages ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <div className="max-w-5xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/admin/incidencias" className="text-xs text-stone-500 underline">← Incidencias</Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="h1">{i.subject}</h1>
        <Badge group="incident_status" value={i.status} />
        <Badge group="incident_priority" value={i.priority} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {messages.map((m: { id: string; body: string; is_internal: boolean; author_id: string | null; created_at: string }) => {
            const fromCustomer = m.author_id && m.author_id === i.customer_id;
            return (
              <div key={m.id} className={`border p-4 text-sm ${m.is_internal ? "border-amber-200 bg-amber-50" : fromCustomer ? "border-line bg-white" : "border-ink bg-white"}`}>
                <p className="mb-2 text-xs text-stone-500">
                  {m.is_internal ? "Nota interna" : fromCustomer ? "Cliente" : "Tienda"} · {fecha(m.created_at)}
                </p>
                <p className="whitespace-pre-line">{m.body}</p>
              </div>
            );
          })}
          {!messages.length && <p className="text-sm text-stone-500">Sin mensajes todavía.</p>}
          <form action={replyIncident.bind(null, id)} className="card space-y-3">
            <textarea className="input min-h-28" name="body" placeholder="Escribe una respuesta…" required />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_internal" /> Nota interna (el cliente no la ve)</label>
              <button className="btn">Enviar</button>
            </div>
          </form>
        </div>
        <form action={updateIncident.bind(null, id)} className="card h-fit space-y-3 text-sm">
          <h2 className="h2">Gestión</h2>
          <p>Cliente: {i.email ?? "—"}</p>
          <p>Pedido: {order ? <Link className="underline" href={`/admin/pedidos/${order.id}`}>#{order.number}</Link> : "—"}</p>
          <p className="text-xs text-stone-500">Abierta el {fecha(i.created_at)}</p>
          <div><span className="label">Estado</span><EnumSelect group="incident_status" name="status" defaultValue={i.status} /></div>
          <div><span className="label">Prioridad</span><EnumSelect group="incident_priority" name="priority" defaultValue={i.priority} /></div>
          <div><span className="label">Tipo</span><EnumSelect group="incident_type" name="type" defaultValue={i.type} /></div>
          <div>
            <span className="label">Asignada a</span>
            <select className="input" name="assigned_to" defaultValue={i.assigned_to === staff.id ? "me" : (i.assigned_to ?? "")}>
              <option value="">Nadie</option>
              <option value="me">A mí</option>
              {i.assigned_to && i.assigned_to !== staff.id && <option value={i.assigned_to}>Otra persona del equipo</option>}
            </select>
          </div>
          <button className="btn w-full">Guardar</button>
        </form>
      </div>
    </div>
  );
}
