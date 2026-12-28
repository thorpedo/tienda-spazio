import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { imageUrl, optionsLabel } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { loadShippingTypes, rateFor } from "@/lib/shipping-types";
import { JsonLd, RETURN_POLICY, shippingDetails, SITE_URL } from "@/lib/seo";
import { AddToCart } from "./add-to-cart";

// cache(): generateMetadata y la página comparten la misma consulta en cada petición.
const getProduct = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("*, categories(name, slug), product_images(*), product_variants(*)")
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();
  return data;
});

/** Primeras frases de la descripción, cortadas en una palabra entera (máx. ~160 caracteres). */
function summary(text: string | null | undefined, max = 160) {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return t.slice(0, t.lastIndexOf(" ", max - 1)).replace(/[,.;:\s]+$/, "") + "…";
}

export async function generateMetadata({ params }: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return {};
  const title = p.seo_title || p.name;
  const description = p.seo_description || summary(p.description) || undefined;
  const url = `/producto/${encodeURIComponent(p.slug)}`;
  const images = [...(p.product_images ?? [])]
    .sort((a, b) => a.position - b.position)
    .slice(0, 4)
    .map((img) => ({ url: imageUrl(img.storage_path), alt: img.alt ?? p.name }));
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description },
  };
}

export default async function ProductPage({ params }: PageProps<"/producto/[slug]">) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const images = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position);
  const variants = [...(p.product_variants ?? [])]
    .filter((v) => v.is_active)
    .sort((a, b) => a.position - b.position)
    .map((v) => ({ id: v.id, label: optionsLabel(v.options).replace(/^[^:]+: /, "").replace(/ · [^:]+: /g, " · "), priceCents: v.price_cents ?? p.base_price_cents, stock: v.stock_on_hand, sku: v.sku as string }));

  const supabase = await createClient();
  const [settings, shippingTypes] = await Promise.all([getStoreSettings(), loadShippingTypes(supabase).catch(() => null)]);
  // Sin tarifas legibles no se publica precio de envío: nunca lo inventamos.
  const rate = shippingTypes ? rateFor(shippingTypes, p.shipping_type_id ?? null) : null;
  const category = p.categories as { name: string; slug: string } | null;
  const url = `${SITE_URL}/producto/${encodeURIComponent(p.slug)}`;
  const brand = { "@type": "Brand", name: settings.storeName };
  const offers = variants.map((v) => ({
    "@type": "Offer",
    url,
    sku: v.sku,
    name: v.label || undefined,
    price: (v.priceCents / 100).toFixed(2),
    priceCurrency: "EUR",
    availability: v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@id": `${SITE_URL}/#tienda` },
    ...(rate && { shippingDetails: shippingDetails(rate, v.priceCents) }),
    hasMerchantReturnPolicy: RETURN_POLICY,
  }));

  // Datos estructurados de producto (precio, stock, envío y devoluciones) y migas de pan.
  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      "@id": `${url}#producto`,
      name: p.name,
      url,
      ...(p.description && { description: p.description }),
      ...(images.length && { image: images.map((img) => imageUrl(img.storage_path)) }),
      ...(category && { category: category.name }),
      ...(variants.length === 1 && { sku: offers[0].sku }),
      brand,
      ...(offers.length && { offers: offers.length === 1 ? offers[0] : offers }),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Inicio", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Tienda", item: `${SITE_URL}/tienda` },
        ...(category
          ? [{ "@type": "ListItem", position: 3, name: category.name, item: `${SITE_URL}/tienda?categoria=${encodeURIComponent(category.slug)}` }]
          : []),
        { "@type": "ListItem", position: category ? 4 : 3, name: p.name, item: url },
      ],
    },
  ];

  return (
    <div className="grid gap-6 md:grid-cols-2 md:gap-10">
      <JsonLd data={structured} />
      <div className="space-y-4">
        {images.map((img, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={img.id} src={imageUrl(img.storage_path)} alt={img.alt ?? p.name} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} decoding="async" className="w-full bg-mist object-cover" />
        ))}
        {!images.length && <div className="aspect-[3/4] bg-mist" />}
      </div>
      <div className="md:sticky md:top-10 md:self-start">
        <nav aria-label="Migas de pan" className="mb-3 text-xs uppercase tracking-widest text-stone-500">
          <Link href="/tienda" className="hover:text-ink">Tienda</Link>
          {category && (
            <>
              <span className="mx-2">/</span>
              <Link href={`/tienda?categoria=${category.slug}`} className="hover:text-ink">{category.name}</Link>
            </>
          )}
        </nav>
        <h1 className="mb-2 text-2xl font-light">{p.name}</h1>
        <AddToCart productName={p.name} slug={p.slug} image={images[0] ? imageUrl(images[0].storage_path) : undefined} variants={variants} />
        {p.description && <p className="mt-8 text-sm leading-relaxed whitespace-pre-line text-stone-700">{p.description}</p>}
      </div>
    </div>
  );
}
