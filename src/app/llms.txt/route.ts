import { euros, eventDates } from "@/lib/format";
import { RETURN_WINDOW_DAYS } from "@/lib/legal";
import { rateText } from "@/lib/shipping";
import { loadShippingTypes } from "@/lib/shipping-types";
import { publicClient, SITE_URL, STORE_DESCRIPTION } from "@/lib/seo";

// Se regenera como mucho una vez por hora, igual que el sitemap.
export const revalidate = 3600;

/** Texto en una línea y como mucho `max` caracteres. */
function oneLine(text: string | null | undefined, max = 200) {
  return (text ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * /llms.txt: resumen en Markdown de la tienda para asistentes y buscadores con IA
 * (ChatGPT, Perplexity, Claude, Gemini...). Formato propuesto en https://llmstxt.org
 */
export async function GET() {
  const supabase = publicClient();
  const now = new Date().toISOString();
  const [{ data: settings }, { data: categories }, { data: products }, { data: events }, shippingTypes] = await Promise.all([
    supabase.from("store_settings").select("store_name, contact_email").maybeSingle(),
    supabase.from("categories").select("id, name, slug").order("position"),
    supabase
      .from("products")
      .select("name, slug, description, seo_description, base_price_cents, category_id")
      .eq("status", "active")
      .order("created_at", { ascending: false }),
    supabase
      .from("events")
      .select("title, body, starts_at, ends_at, location")
      .eq("is_visible", true)
      .or(`starts_at.gte.${now},ends_at.gte.${now}`)
      .order("starts_at"),
    loadShippingTypes(supabase).catch(() => null),
  ]);

  const name = settings?.store_name ?? "Spazio en Blanco";
  const productLine = (p: NonNullable<typeof products>[number]) => {
    const about = oneLine(p.seo_description || p.description);
    return `- [${p.name}](${SITE_URL}/producto/${encodeURIComponent(p.slug)}): ${euros(p.base_price_cents)}${about ? `. ${about}` : ""}`;
  };

  const sections: string[] = [];
  for (const c of categories ?? []) {
    const list = (products ?? []).filter((p) => p.category_id === c.id);
    if (list.length) sections.push(`## ${c.name}\n\n${list.map(productLine).join("\n")}`);
  }
  const loose = (products ?? []).filter((p) => !p.category_id || !(categories ?? []).some((c) => c.id === p.category_id));
  if (loose.length) sections.push(`## ${sections.length ? "Otros productos" : "Productos"}\n\n${loose.map(productLine).join("\n")}`);
  if (events?.length) {
    const lines = events.map((e) => {
      const about = oneLine(e.body);
      return `- ${e.title}: ${eventDates(e.starts_at, e.ends_at)}${e.location ? `, ${oneLine(e.location, 120)}` : ""}${about ? `. ${about}` : ""}`;
    });
    sections.push(`## Próximos cursos y eventos\n\nMás información en la [agenda](${SITE_URL}/agenda).\n\n${lines.join("\n")}`);
  }

  const shipping = shippingTypes?.length
    ? `Solo a direcciones de España. Cada producto tiene su tarifa (${shippingTypes.map((t) => `${t.name}: ${rateText(t)}`).join("; ")}); si un pedido mezcla tarifas, se cobra un solo envío, el más caro.`
    : "Solo a direcciones de España. Los gastos se muestran en el carrito antes de pagar.";

  const body = `# ${name}

> ${STORE_DESCRIPTION}

Tienda online en español de artesanía y cursos. Precios en euros con IVA incluido.

- Envíos: ${shipping}
- Devoluciones: ${RETURN_WINDOW_DAYS} días naturales desde la entrega.${settings?.contact_email ? `\n- Contacto: ${settings.contact_email}` : ""}

${sections.map((s) => `${s}\n\n`).join("")}## Páginas

- [Inicio](${SITE_URL}/)
- [Tienda](${SITE_URL}/tienda): catálogo completo.
- [Agenda](${SITE_URL}/agenda): cursos y eventos.
- [Términos y condiciones](${SITE_URL}/terminos): envíos, plazos, devoluciones, garantía y pago.
- [Aviso legal](${SITE_URL}/aviso-legal): datos del titular de la tienda.
- [Mapa del sitio](${SITE_URL}/sitemap.xml)
`;

  return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
