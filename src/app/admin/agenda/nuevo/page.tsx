import Link from "next/link";
import { requireEditor } from "@/lib/auth";
import { Flash, type SP } from "@/components/flash";
import { createEvent } from "../actions";
import { EventFields } from "../event-fields";

export const metadata = { title: "Nuevo evento" };

export default async function NewEvent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireEditor();
  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/admin/agenda" className="text-xs text-stone-500 underline">← Agenda</Link>
      <h1 className="h1 mt-2 mb-6">Nuevo evento</h1>
      <form action={createEvent} className="card">
        <EventFields />
        <button className="btn mt-4">Añadir evento</button>
      </form>
    </div>
  );
}
