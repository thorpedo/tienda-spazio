"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart";
import { euros } from "@/lib/format";

type Variant = { id: string; label: string; priceCents: number; stock: number };

export function AddToCart({ productName, slug, image, variants }: { productName: string; slug: string; image?: string; variants: Variant[] }) {
  const { add } = useCart();
  const firstAvailable = variants.find((v) => v.stock > 0) ?? variants[0];
  const [variantId, setVariantId] = useState(firstAvailable?.id);
  const [added, setAdded] = useState(false);
  const variant = variants.find((v) => v.id === variantId);

  if (!variants.length) return <p className="text-sm text-stone-500">No disponible.</p>;

  return (
    <div className="space-y-4">
      <p className="text-lg">{euros(variant?.priceCents)}</p>
      {variants.length > 1 || variants[0].label ? (
        <div className="flex flex-wrap gap-2">
          {variants.map((v) => (
            <button
              key={v.id}
              type="button"
              disabled={v.stock <= 0}
              onClick={() => { setVariantId(v.id); setAdded(false); }}
              className={`border px-3 py-2 text-sm disabled:text-stone-300 disabled:line-through ${v.id === variantId ? "border-ink" : "border-line"}`}
            >
              {v.label || "Única"}
            </button>
          ))}
        </div>
      ) : null}
      {variant && variant.stock > 0 && variant.stock <= 3 && <p className="text-xs text-amber-700">Últimas {variant.stock} unidades</p>}
      <button
        className="btn w-full py-3"
        disabled={!variant || variant.stock <= 0}
        onClick={() => {
          if (!variant) return;
          add({ variantId: variant.id, productName, slug, options: variant.label, priceCents: variant.priceCents, image, quantity: 1 });
          setAdded(true);
        }}
      >
        {variant && variant.stock > 0 ? "Añadir al carrito" : "Agotado"}
      </button>
      {added && (
        <p className="text-sm">Añadido. <Link href="/carrito" className="underline">Ver carrito</Link></p>
      )}
    </div>
  );
}
