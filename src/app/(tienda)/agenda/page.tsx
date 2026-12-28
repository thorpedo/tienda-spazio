import { createClient } from "@/lib/supabase/server";
import { BlockText } from "@/components/block-text";
import { contentImageUrl, eventFrom } from "@/lib/content";
import { eventDates, isoToMadrid, madridToIso } from "@/lib/format";

import { JsonLd, SITE_URL } from "@/lib/seo";

export const metadata = {
  title: "Agenda",
  description: "Próximos cursos y eventos de Spazio en Blanco",
  alternates: { canonical: "/agenda" },
  openGraph: { url: "/agenda", title: "Agenda de cursos y eventos" },
};

/** Próximos eventos. Se editan en el backoffice: Agenda. */
export default async function Agenda() {
  const supabase = await createClient();
  const now = new Date().toISOString();
  // Un evento se ve hasta que acaba o, como mínimo, hasta el final del día en que empieza.
  const today = madridToIso(`${isoToMadrid(now).slice(0, 10)}T00:00`);
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("is_visible", true)
    .or(`starts_at.gte.${today},ends_at.gte.${now}`)
    .order("starts_at");
  if (error) throw new Error(`No se pudo leer la agenda: ${error.message}`);
  const events = data.map(eventFrom);
  // Cada curso o evento como Event de schema.org: fecha, lugar y descripción para Google y las IAs.
  const structured = events.map((e) => ({
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    startDate: e.startsAt,
    ...(e.endsAt && { endDate: e.endsAt }),
    ...(e.body && { description: e.body }),
    ...(e.imagePath && { image: contentImageUrl(e.imagePath) }),
    ...(e.location && { location: { "@type": "Place", name: e.location, address: e.location } }),
    eventStatus: "https://schema.org/EventScheduled",
    organizer: { "@id": `${SITE_URL}/#tienda`, name: "Spazio en Blanco", url: `${SITE_URL}/` },
    url: `${SITE_URL}/agenda`,
  }));

  return (
    <>
      {!!structured.length && <JsonLd data={structured} />}
      <h1 className="h1 mb-6 sm:mb-8">Agenda</h1>
      {!events.length && <p className="py-20 text-center text-sm text-stone-500">Ahora mismo no hay nada programado. Vuelve pronto.</p>}
      <div className="divide-y divide-line">
        {events.map((e) => (
          <article key={e.id} className="grid gap-5 py-8 first:pt-0 md:grid-cols-[16rem_1fr] md:gap-10">
            {e.imagePath ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={contentImageUrl(e.imagePath)} alt={e.imageAlt ?? ""} loading="lazy" className="aspect-[4/3] w-full bg-mist object-cover" />
            ) : (
              <div className="hidden bg-mist md:block md:aspect-[4/3]" />
            )}
            <div className="min-w-0">
              <p className="text-sm text-stone-500 first-letter:uppercase">
                <time dateTime={e.startsAt}>{eventDates(e.startsAt, e.endsAt)}</time>
              </p>
              <h2 className="mt-1 text-2xl font-light tracking-tight break-words">{e.title}</h2>
              {e.location && <p className="mt-1 text-sm break-words">{e.location}</p>}
              <BlockText block={e} className="mt-4 text-sm leading-relaxed text-stone-600" buttonClass="btn-ghost mt-5 px-5 py-2.5" />
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
