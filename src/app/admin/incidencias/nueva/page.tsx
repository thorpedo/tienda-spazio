import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { EnumSelect } from "@/components/select";
import { createIncident } from "../actions";

export const metadata = { title: "Nueva incidencia" };

export default async function NewIncident({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const pedido = typeof sp.pedido === "string" ? sp.pedido : "";
  const supabase = await createClient();
  const { data: order } = pedido
    ? await supabase.from("orders").select("id, number, email").eq("id", pedido).maybeSingle()
    : { data: null };

  return (
    <div className="max-w-2xl">
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6">Nueva incidencia{order && ` · pedido #${order.number}`}</h1>
      <form action={createIncident} className="card space-y-4">
        {order && <input type="hidden" name="order_id" value={order.id} />}
        <div><span className="label">Asunto</span><input className="input" name="subject" required /></div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><span className="label">Tipo</span><EnumSelect group="incident_type" name="type" defaultValue="other" /></div>
          <div><span className="label">Prioridad</span><EnumSelect group="incident_priority" name="priority" defaultValue="normal" /></div>
        </div>
        <div><span className="label">Email del cliente</span><input className="input" name="email" type="email" defaultValue={order?.email ?? ""} /></div>
        <div><span className="label">Descripción (nota interna)</span><textarea className="input min-h-28" name="body" /></div>
        <button className="btn">Crear incidencia</button>
      </form>
    </div>
  );
}
