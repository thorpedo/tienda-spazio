import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { BlockText } from "@/components/block-text";
import { PRODUCT_CARD_COLUMNS, ProductGrid } from "@/components/product-grid";
import { contentImageUrl, loadHome } from "@/lib/content";
import { getStoreSettings } from "@/lib/settings";
import { JsonLd, SITE_URL, storeJsonLd } from "@/lib/seo";

export const metadata = { alternates: { canonical: "/" }, openGraph: { url: "/" } };

const HOME_PRODUCTS = 4;

/** Página de inicio. Textos, fotos y secciones se editan en el backoffice: Portada. */
export default async function Home({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { page, sections } = await loadHome(supabase);
  const { data: products } = page.showProducts
    ? await supabase.from("products").select(PRODUCT_CARD_COLUMNS).eq("status", "active").order("created_at", { ascending: false }).limit(HOME_PRODUCTS)
    : { data: null };
  // El equipo recibe también las ocultas (RLS); aquí nunca se pintan.
  const visible = sections.filter((s) => s.isVisible);
  const settings = await getStoreSettings();
  // Datos estructurados: quién es la tienda y cuál es su web (Google y buscadores con IA los leen).
  const structured = [
    storeJsonLd(settings),
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#web`,
      url: `${SITE_URL}/`,
      name: settings.storeName,
      inLanguage: "es-ES",
      publisher: { "@id": `${SITE_URL}/#tienda` },
    },
  ];

  return (
    <>
      <JsonLd data={structured} />
      <Flash ok={sp.ok} error={sp.error} />

      <section className={page.imagePath ? "grid items-center gap-8 md:grid-cols-2 md:gap-12" : "py-16 text-center sm:py-28"}>
        {page.imagePath && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={contentImageUrl(page.imagePath)} alt={page.imageAlt ?? ""} fetchPriority="high" className="aspect-[4/5] w-full bg-mist object-cover md:order-2" />
        )}
        <div>
          <h1 className="text-4xl font-light tracking-tight break-words sm:text-6xl">{page.title}</h1>
          <BlockText block={page} className={`mt-5 text-stone-600 ${page.imagePath ? "" : "mx-auto max-w-xl"}`} buttonClass="btn mt-8 px-6 py-3" />
        </div>
      </section>

      {visible.map((s, i) => (
        <section
          key={s.id}
          className={`mt-16 sm:mt-24 ${s.imagePath ? "grid items-center gap-8 md:grid-cols-2 md:gap-12" : "mx-auto max-w-2xl text-center"}`}
        >
          {s.imagePath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={contentImageUrl(s.imagePath)} alt={s.imageAlt ?? ""} loading="lazy" className={`aspect-[4/3] w-full bg-mist object-cover ${i % 2 ? "md:order-2" : ""}`} />
          )}
          <div>
            {s.title && <h2 className="text-2xl font-light tracking-tight break-words sm:text-3xl">{s.title}</h2>}
            <BlockText block={s} className="mt-4 text-sm leading-relaxed text-stone-600" buttonClass="btn-ghost mt-6 px-5 py-2.5" />
          </div>
        </section>
      ))}

      {!!products?.length && (
        <section className="mt-16 sm:mt-24">
          <div className="mb-6 flex items-baseline justify-between gap-4">
            <h2 className="text-2xl font-light tracking-tight">{page.productsTitle ?? "Productos"}</h2>
            <Link href="/tienda" className="shrink-0 text-sm underline">Ver todo</Link>
          </div>
          <ProductGrid products={products} />
        </section>
      )}
    </>
  );
}
