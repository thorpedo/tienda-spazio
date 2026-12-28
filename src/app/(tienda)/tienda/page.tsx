import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { PRODUCT_CARD_COLUMNS, ProductGrid } from "@/components/product-grid";

import type { Metadata } from "next";
import { JsonLd, SITE_URL, STORE_DESCRIPTION } from "@/lib/seo";

/** Título y canónica propios para cada categoría (?categoria=slug); si no existe, la de /tienda. */
export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const slug = typeof sp.categoria === "string" ? sp.categoria : "";
  const shop: Metadata = {
    title: "Tienda",
    description: `Artesanía de Spazio en Blanco. ${STORE_DESCRIPTION}`,
    alternates: { canonical: "/tienda" },
    openGraph: { url: "/tienda", title: "Tienda" },
  };
  if (!slug) return shop;
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("name, slug").eq("slug", slug).maybeSingle();
  if (!data) return shop;
  const url = `/tienda?categoria=${encodeURIComponent(data.slug)}`;
  return {
    title: data.name,
    description: `${data.name} en Spazio en Blanco. ${STORE_DESCRIPTION}`,
    alternates: { canonical: url },
    openGraph: { url, title: data.name },
  };
}

export default async function Shop({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const cat = typeof sp.categoria === "string" ? sp.categoria : "";
  const supabase = await createClient();
  const { data: categories } = await supabase.from("categories").select("id, name, slug").order("position");
  const catId = categories?.find((c) => c.slug === cat)?.id;
  let query = supabase
    .from("products")
    .select(PRODUCT_CARD_COLUMNS)
    .eq("status", "active")
    .order("created_at", { ascending: false });
  if (catId) query = query.eq("category_id", catId);
  const productsRes = await query;
  const products = productsRes.data ?? [];
  const category = categories?.find((c) => c.id === catId);
  // Lista de productos para buscadores (ItemList de schema.org).
  const structured = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: category ? category.name : "Tienda",
    itemListElement: products.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/producto/${encodeURIComponent(p.slug)}`,
      name: p.name,
    })),
  };

  return (
    <>
      <JsonLd data={structured} />
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6 sm:mb-8">{category ? category.name : "Tienda"}</h1>
      {!!categories?.length && (
        <nav className="mb-6 flex flex-wrap gap-x-4 gap-y-2 text-xs uppercase tracking-widest sm:mb-8">
          <Link href="/tienda" className={!cat ? "underline" : "text-stone-500"}>Todo</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/tienda?categoria=${c.slug}`} className={cat === c.slug ? "underline" : "text-stone-500"}>{c.name}</Link>
          ))}
        </nav>
      )}
      <ProductGrid products={products} />
      {!products.length && <p className="py-20 text-center text-sm text-stone-500">Pronto habrá productos aquí.</p>}
    </>
  );
}
