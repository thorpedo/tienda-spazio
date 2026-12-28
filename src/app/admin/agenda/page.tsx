import Link from "next/link";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { eventFrom } from "@/lib/content";
import { eventDates } from "@/lib/format";

export const metadata = { title: "Agenda" };

export default async function AgendaAdmin({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireEditor();
  const supabase = await createClient();
  const { data, error } = await supabase.from("events").select("*").order("starts_at", { ascending: false });
  if (error) throw new Error(`No se pudo leer la agenda: ${error.message}`);
  const events = data.map(eventFrom);

  return (
    <div className="max-w-4xl">
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Agenda</h1>
        <div className="flex gap-2">
          <Link href="/agenda" target="_blank" className="btn-ghost">Ver la agenda</Link>
          <Link href="/admin/agenda/nuevo" className="btn">Añadir evento</Link>
        </div>
      </div>
      <p className="mb-6 text-sm text-stone-500">
        Cursos y eventos con fecha. En la web salen los próximos, del más cercano al más lejano; los pasados desaparecen solos.
      </p>
      <div className="card p-0">
        <table className="table">
          <thead><tr><th>Evento</th><th>Fecha</th><th>Lugar</th><th>En la web</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td><Link href={`/admin/agenda/${e.id}`} className="underline">{e.title}</Link></td>
                <td>{eventDates(e.startsAt, e.endsAt)}</td>
                <td>{e.location ?? "—"}</td>
                <td>{e.isVisible ? "Visible" : <span className="text-amber-700">Oculto</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!events.length && <p className="p-5 text-sm text-stone-500">Todavía no hay eventos.</p>}
      </div>
    </div>
  );
}
