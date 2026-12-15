import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { imageUrl, optionsLabel } from "@/lib/format";
import { AddToCart } from "./add-to-cart";

async function getProduct(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("*, product_images(*), product_variants(*)")
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();
  return data;
}

export async function generateMetadata({ params }: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  return p ? { title: p.seo_title || p.name, description: p.seo_description || p.description?.slice(0, 160) } : {};
}

export default async function ProductPage({ params }: PageProps<"/producto/[slug]">) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const images = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position);
  const variants = [...(p.product_variants ?? [])]
    .filter((v) => v.is_active)
    .sort((a, b) => a.position - b.position)
    .map((v) => ({ id: v.id, label: optionsLabel(v.options).replace(/^[^:]+: /, "").replace(/ · [^:]+: /g, " · "), priceCents: v.price_cents ?? p.base_price_cents, stock: v.stock_on_hand }));

  return (
    <div className="grid gap-6 md:grid-cols-2 md:gap-10">
      <div className="space-y-4">
        {images.map((img) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={img.id} src={imageUrl(img.storage_path)} alt={img.alt ?? p.name} className="w-full bg-mist object-cover" />
        ))}
        {!images.length && <div className="aspect-[3/4] bg-mist" />}
      </div>
      <div className="md:sticky md:top-10 md:self-start">
        <h1 className="mb-2 text-2xl font-light">{p.name}</h1>
        <AddToCart productName={p.name} slug={p.slug} image={images[0] ? imageUrl(images[0].storage_path) : undefined} variants={variants} />
        {p.description && <p className="mt-8 text-sm leading-relaxed whitespace-pre-line text-stone-700">{p.description}</p>}
      </div>
    </div>
  );
}
