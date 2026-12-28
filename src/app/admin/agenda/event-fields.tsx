import { BlockFields } from "@/components/block-fields";
import type { StoreEvent } from "@/lib/content";
import { isoToMadrid } from "@/lib/format";

export function EventFields({ event }: { event?: StoreEvent }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Empieza</span>
          <input className="input" type="datetime-local" name="starts_at" defaultValue={event ? isoToMadrid(event.startsAt) : ""} required />
        </label>
        <label>
          <span className="label">Acaba (opcional)</span>
          <input className="input" type="datetime-local" name="ends_at" defaultValue={event?.endsAt ? isoToMadrid(event.endsAt) : ""} />
        </label>
      </div>
      <label className="block">
        <span className="label">Lugar (opcional)</span>
        <input className="input" name="location" maxLength={200} defaultValue={event?.location ?? ""} />
      </label>
      <BlockFields block={event} titleRequired maxBody={5000} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_visible" defaultChecked={event?.isVisible ?? true} /> Mostrar en la web
      </label>
    </div>
  );
}
