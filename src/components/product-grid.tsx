import Link from "next/link";
import { euros, imageUrl } from "@/lib/format";

/** Columnas de products que necesita <ProductGrid/>. */
export const PRODUCT_CARD_COLUMNS =
  "id, name, slug, base_price_cents, compare_at_cents, product_images(storage_path, alt, position), product_variants(stock_on_hand, is_active)";

type ProductCard = {
  id: string;
  name: string;
  slug: string;
  base_price_cents: number;
  compare_at_cents: number | null;
  product_images: { storage_path: string; alt: string | null; position: number }[] | null;
  product_variants: { stock_on_hand: number; is_active: boolean }[] | null;
};

export function ProductGrid({ products }: { products: ProductCard[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p, i) => {
        const cover = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
        const soldOut = !(p.product_variants ?? []).some((v) => v.is_active && v.stock_on_hand > 0);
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
  );
}
