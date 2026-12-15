import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { euros, imageUrl } from "@/lib/format";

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

  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      {!!categories?.length && (
        <nav className="mb-6 flex flex-wrap gap-x-4 gap-y-2 text-xs uppercase tracking-widest sm:mb-8">
          <Link href="/" className={!cat ? "underline" : "text-stone-500"}>Todo</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/?categoria=${c.slug}`} className={cat === c.slug ? "underline" : "text-stone-500"}>{c.name}</Link>
          ))}
        </nav>
      )}
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
        {products.map((p) => {
          const cover = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
          const soldOut = !(p.product_variants ?? []).some((v: { stock_on_hand: number; is_active: boolean }) => v.is_active && v.stock_on_hand > 0);
          return (
            <Link key={p.id} href={`/producto/${p.slug}`} className="group">
              <div className="relative aspect-[3/4] overflow-hidden bg-mist">
                {cover && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imageUrl(cover.storage_path)} alt={cover.alt ?? p.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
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
