import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { euros, imageUrl } from "@/lib/format";
import type { Metadata } from "next";
import { getStoreSettings } from "@/lib/settings";
import { JsonLd, SITE_URL, STORE_DESCRIPTION } from "@/lib/seo";

/** Título y canónica propios para cada categoría (?categoria=slug); el resto apunta a la portada. */
export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const slug = typeof sp.categoria === "string" ? sp.categoria : "";
  const home: Metadata = { alternates: { canonical: "/" }, openGraph: { url: "/" } };
  if (!slug) return home;
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("name, slug").eq("slug", slug).maybeSingle();
  if (!data) return home;
  const url = `/?categoria=${encodeURIComponent(data.slug)}`;
  return {
    title: data.name,
    description: `${data.name} en Spazio en Blanco. ${STORE_DESCRIPTION}`,
    alternates: { canonical: url },
    openGraph: { url, title: data.name },
  };
}

export default async function Home({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const cat = typeof sp.categoria === "string" ? sp.categoria : "";
  const supabase = await createClient();
  const { data: categories } = await supabase.from("categories").select("id, name, slug").order("position");
  const catId = categories?.find((c) => c.slug === cat)?.id;
  let query = supabase
    .from("products")
    .select("id, name, slug, base_price_cents, compare_at_cents, product_images(storage_path, alt, position), product_variants(stock_on_hand, is_active)")
    .eq("status", "active")
    .order("created_at", { ascending: false });
  if (catId) query = query.eq("category_id", catId);
  const productsRes = await query;
  const products = productsRes.data ?? [];
  const settings = await getStoreSettings();
  const category = categories?.find((c) => c.id === catId);

  // Datos estructurados: quién es la tienda y qué vende (Google y buscadores con IA los leen).
  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "OnlineStore",
      "@id": `${SITE_URL}/#tienda`,
      name: settings.storeName,
      url: `${SITE_URL}/`,
      description: STORE_DESCRIPTION,
      ...(settings.logoUrl && { logo: settings.logoUrl }),
      ...(settings.legalName && { legalName: settings.legalName }),
      ...(settings.taxId && { vatID: settings.taxId }),
      ...(settings.contactEmail && { email: settings.contactEmail }),
      ...(settings.contactPhone && { telephone: settings.contactPhone }),
      ...(settings.fiscalAddress && { address: settings.fiscalAddress }),
      areaServed: "ES",
      currenciesAccepted: "EUR",
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#web`,
      url: `${SITE_URL}/`,
      name: settings.storeName,
      inLanguage: "es-ES",
      publisher: { "@id": `${SITE_URL}/#tienda` },
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: category ? category.name : "Productos",
      itemListElement: products.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${SITE_URL}/producto/${encodeURIComponent(p.slug)}`,
        name: p.name,
      })),
    },
  ];

  return (
    <>
      <JsonLd data={structured} />
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="sr-only">{category ? `${category.name} · ${settings.storeName}` : `${settings.storeName}: artesanía y cursos`}</h1>
      {!!categories?.length && (
        <nav className="mb-6 flex flex-wrap gap-x-4 gap-y-2 text-xs uppercase tracking-widest sm:mb-8">
          <Link href="/" className={!cat ? "underline" : "text-stone-500"}>Todo</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/?categoria=${c.slug}`} className={cat === c.slug ? "underline" : "text-stone-500"}>{c.name}</Link>
          ))}
        </nav>
      )}
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
        {products.map((p, i) => {
          const cover = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
          const soldOut = !(p.product_variants ?? []).some((v: { stock_on_hand: number; is_active: boolean }) => v.is_active && v.stock_on_hand > 0);
          return (
            <Link key={p.id} href={`/producto/${p.slug}`} className="group">
              <div className="relative aspect-[3/4] overflow-hidden bg-mist">
                {cover && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imageUrl(cover.storage_path)} alt={cover.alt ?? p.name} loading={i < 4 ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                )}
                {soldOut && <span className="absolute top-2 left-2 bg-white px-2 py-1 text-[10px] uppercase tracking-widest">Agotado</span>}
              </div>
              <p className="mt-3 text-sm">{p.name}</p>
              <p className="text-sm text-stone-500">
                {p.compare_at_cents && <span className="mr-2 line-through">{euros(p.compare_at_cents)}</span>}
                {euros(p.base_price_cents)}
              </p>
            </Link>
          );
        })}
      </div>
      {!products.length && <p className="py-20 text-center text-sm text-stone-500">Pronto habrá productos aquí.</p>}
    </>
  );
}
