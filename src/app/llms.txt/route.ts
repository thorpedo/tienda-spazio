import { createClient } from "@supabase/supabase-js";
import { euros, FREE_SHIPPING_FROM_CENTS, SHIPPING_CENTS } from "@/lib/format";
import { RETURN_WINDOW_DAYS } from "@/lib/legal";
import { SITE_URL, STORE_DESCRIPTION } from "@/lib/seo";

// Se regenera como mucho una vez por hora, igual que el sitemap.
export const revalidate = 3600;

/**
 * /llms.txt: resumen en Markdown de la tienda para asistentes y buscadores con IA
 * (ChatGPT, Perplexity, Claude, Gemini...). Formato propuesto en https://llmstxt.org
 */
export async function GET() {
  // Cliente anónimo sin cookies: solo lo que la RLS deja ver al público.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const [{ data: settings }, { data: categories }, { data: products }] = await Promise.all([
    supabase.from("store_settings").select("store_name, contact_email").maybeSingle(),
    supabase.from("categories").select("id, name, slug").order("position"),
    supabase
      .from("products")
      .select("name, slug, description, seo_description, base_price_cents, category_id")
      .eq("status", "active")
      .order("created_at", { ascending: false }),
  ]);

  const name = settings?.store_name ?? "Spazio en Blanco";
  const line = (p: NonNullable<typeof products>[number]) => {
    const about = (p.seo_description || p.description || "").replace(/\s+/g, " ").trim().slice(0, 200);
    return `- [${p.name}](${SITE_URL}/producto/${encodeURIComponent(p.slug)}): ${euros(p.base_price_cents)}${about ? `. ${about}` : ""}`;
  };

  const sections: string[] = [];
  for (const c of categories ?? []) {
    const list = (products ?? []).filter((p) => p.category_id === c.id);
    if (list.length) sections.push(`## ${c.name}\n\n${list.map(line).join("\n")}`);
  }
  const loose = (products ?? []).filter((p) => !p.category_id || !(categories ?? []).some((c) => c.id === p.category_id));
  if (loose.length) sections.push(`## ${sections.length ? "Otros productos" : "Productos"}\n\n${loose.map(line).join("\n")}`);

  const body = `# ${name}

> ${STORE_DESCRIPTION}

Tienda online en español de artesanía y cursos. Precios en euros con IVA incluido.

- Envíos: solo a direcciones de España. ${euros(SHIPPING_CENTS)} por pedido; gratis a partir de ${euros(FREE_SHIPPING_FROM_CENTS)}.
- Devoluciones: ${RETURN_WINDOW_DAYS} días naturales desde la entrega.${settings?.contact_email ? `\n- Contacto: ${settings.contact_email}` : ""}

${sections.map((s) => `${s}\n\n`).join("")}## Información

- [Términos y condiciones](${SITE_URL}/terminos): envíos, plazos, devoluciones, garantía y pago.
- [Aviso legal](${SITE_URL}/aviso-legal): datos del titular de la tienda.
- [Mapa del sitio](${SITE_URL}/sitemap.xml)
`;

  return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
