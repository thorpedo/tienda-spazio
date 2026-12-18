import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { fecha } from "@/lib/format";
import { customerReply } from "../../actions";
import { NO_INDEX } from "@/lib/seo";

export const metadata = { title: "Incidencia", robots: NO_INDEX };

export default async function CustomerIncident({ params, searchParams }: PageProps<"/cuenta/incidencias/[id]">) {
  const { id } = await params;
  const sp = await (searchParams as SP);
  const supabase = await createClient();
  // RLS ya oculta las notas internas al cliente
  const { data: i } = await supabase.from("incidents").select("*, incident_messages(*)").eq("id", id).maybeSingle();
  if (!i) notFound();
  const messages = [...(i.incident_messages ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <div className="max-w-2xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/cuenta" className="text-xs text-stone-500 underline">← Mi cuenta</Link>
      <div className="mb-6 flex items-center gap-3">
        <h1 className="h1">{i.subject}</h1>
        <Badge group="incident_status" value={i.status} />
      </div>
      <div className="mb-6 space-y-3">
        {messages.map((m: { id: string; body: string; author_id: string; created_at: string }) => (
          <div key={m.id} className={`border p-4 text-sm ${m.author_id === i.customer_id ? "border-line" : "border-ink"}`}>
            <p className="mb-1 text-xs text-stone-500">{m.author_id === i.customer_id ? "Tú" : "Spazio en Blanco"} · {fecha(m.created_at)}</p>
            <p className="whitespace-pre-line">{m.body}</p>
          </div>
        ))}
      </div>
      {i.status !== "closed" && (
        <form action={customerReply.bind(null, id)} className="space-y-3">
          <textarea className="input min-h-24" name="body" placeholder="Escribe tu mensaje" required />
          <button className="btn">Enviar</button>
        </form>
      )}
    </div>
  );
}
