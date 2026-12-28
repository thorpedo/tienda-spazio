import Link from "next/link";
import { notFound } from "next/navigation";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { eventFrom } from "@/lib/content";
import { deleteEvent, updateEvent } from "../actions";
import { EventFields } from "../event-fields";

export const metadata = { title: "Editar evento" };

export default async function EditEvent({ params, searchParams }: PageProps<"/admin/agenda/[id]">) {
  await requireEditor();
  const { id } = await params;
  const sp = await (searchParams as SP);
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const event = eventFrom(data);

  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/admin/agenda" className="text-xs text-stone-500 underline">← Agenda</Link>
      <h1 className="h1 mt-2 mb-6 break-words">{event.title}</h1>
      <form action={updateEvent.bind(null, id)} className="card mb-6">
        <EventFields event={event} />
        <button className="btn mt-4">Guardar evento</button>
      </form>
      <form action={deleteEvent.bind(null, id)}>
        <button className="btn-danger">Borrar evento</button>
      </form>
    </div>
  );
}
