import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { PRODUCT_CARD_COLUMNS, ProductGrid } from "@/components/product-grid";

export const metadata = { title: "Tienda" };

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

  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6 sm:mb-8">Tienda</h1>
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
