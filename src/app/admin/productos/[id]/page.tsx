import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { centsToInput, imageUrl, optionsToText } from "@/lib/format";
import { loadShippingTypes } from "@/lib/shipping-types";
import { ProductFields } from "../product-form";
import { deleteImage, deleteProduct, deleteVariant, makeCover, publishProduct, updateProduct, uploadImages, upsertVariant } from "../actions";

export const metadata = { title: "Editar producto" };

type Variant = {
  id: string; sku: string; options: Record<string, string>; price_cents: number | null;
  stock_on_hand: number; low_stock_threshold: number; is_active: boolean;
};

export default async function EditProduct({ params, searchParams }: PageProps<"/admin/productos/[id]">) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const { id } = await params;
  const sp = await (searchParams as SP);
  const supabase = await createClient();
  const [{ data: product }, { data: categories }, shippingTypes] = await Promise.all([
    supabase
      .from("products")
      .select("*, product_variants(*), product_images(*)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("categories").select("id, name").order("position"),
    loadShippingTypes(supabase),
  ]);
  if (!product) notFound();

  const variants: Variant[] = [...(product.product_variants ?? [])].sort((a, b) => a.position - b.position || a.sku.localeCompare(b.sku));
  const images = [...(product.product_images ?? [])].sort((a, b) => a.position - b.position);

  return (
    <div className="max-w-5xl">
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/productos" className="text-xs text-stone-500 underline">← Productos</Link>
          <h1 className="h1">{product.name}</h1>
        </div>
        {product.status === "active" && (
          <Link href={`/producto/${product.slug}`} className="btn-ghost" target="_blank">Ver en la tienda</Link>
        )}
      </div>

      {product.status !== "active" && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p>
            <strong>{product.status === "archived" ? "Producto archivado." : "Este producto es un borrador."}</strong>{" "}
            No se ve en la tienda hasta que lo publiques.
          </p>
          <form action={publishProduct.bind(null, id)}>
            <button className="btn">Publicar en la tienda</button>
          </form>
        </div>
      )}
      {product.status === "active" && !variants.some((v) => v.is_active && v.stock_on_hand > 0) && (
        <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Sin stock.</strong> Se ve en la tienda como agotado. Añade unidades desde{" "}
          <Link className="underline" href="/admin/stock">Stock</Link>.
        </div>
      )}

      <form action={updateProduct.bind(null, id)} className="card mb-8 space-y-4">
        <ProductFields product={product} categories={categories ?? []} shippingTypes={shippingTypes} />
        <button className="btn">Guardar</button>
      </form>

      <h2 className="h2">Variantes (talla, color…)</h2>
      <p className="mb-3 text-xs text-stone-500">
        Opciones en formato <code>talla=M, color=Blanco</code>. Deja el precio vacío para usar el del producto.
        El stock se cambia desde <Link className="underline" href="/admin/stock">Stock</Link>.
      </p>
      <div className="card mb-8 space-y-3">
        {variants.map((v) => (
          <div key={v.id} className="flex flex-wrap items-end gap-2 border-b border-line pb-3">
            <form action={upsertVariant.bind(null, id, v.id)} className="flex flex-1 flex-wrap items-end gap-2">
              <Field label="SKU" className="w-full sm:w-36"><input className="input" name="sku" defaultValue={v.sku} required /></Field>
              <Field label="Opciones" className="min-w-48 flex-1"><input className="input" name="options" defaultValue={optionsToText(v.options)} /></Field>
              <Field label="Precio €" className="w-24"><input className="input" name="price" defaultValue={centsToInput(v.price_cents)} /></Field>
              <Field label="Stock mínimo" className="w-24"><input className="input" name="low_stock_threshold" type="number" min={0} defaultValue={v.low_stock_threshold} /></Field>
              <div className="w-16 text-center">
                <span className="label">Stock</span>
                <span className={v.stock_on_hand <= v.low_stock_threshold ? "text-red-700" : ""}>{v.stock_on_hand}</span>
              </div>
              <label className="flex items-center gap-1 pb-2 text-xs"><input type="checkbox" name="is_active" defaultChecked={v.is_active} /> Activa</label>
              <button className="btn-ghost">Guardar</button>
            </form>
            <form action={deleteVariant.bind(null, id, v.id)}>
              <button className="btn-danger">Borrar</button>
            </form>
          </div>
        ))}
        <form action={upsertVariant.bind(null, id, null)} className="flex flex-wrap items-end gap-2 pt-2">
          <Field label="SKU" className="w-full sm:w-36"><input className="input" name="sku" required /></Field>
          <Field label="Opciones" className="min-w-48 flex-1"><input className="input" name="options" placeholder="talla=L, color=Negro" /></Field>
          <Field label="Precio €" className="w-24"><input className="input" name="price" /></Field>
          <Field label="Stock mínimo" className="w-24"><input className="input" name="low_stock_threshold" type="number" min={0} defaultValue={2} /></Field>
          <Field label="Stock inicial" className="w-24"><input className="input" name="initial_stock" type="number" min={0} defaultValue={0} /></Field>
          <input type="hidden" name="is_active" value="on" />
          <button className="btn">Añadir variante</button>
        </form>
      </div>

      <h2 className="h2">Imágenes</h2>
      <div className="card mb-8">
        <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {images.map((img, i) => (
            <div key={img.id} className="space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl(img.storage_path)} alt={img.alt ?? ""} className="aspect-[3/4] w-full object-cover" />
              <div className="flex gap-1 text-xs">
                {i === 0 ? (
                  <span className="text-stone-500">Portada</span>
                ) : (
                  <form action={makeCover.bind(null, id, img.id)}><button className="underline">Hacer portada</button></form>
                )}
                <form action={deleteImage.bind(null, id, img.id)} className="ml-auto">
                  <button className="text-red-700 underline">Quitar</button>
                </form>
              </div>
            </div>
          ))}
        </div>
        <form action={uploadImages.bind(null, id)} className="flex flex-wrap items-end gap-2">
          <input type="file" name="images" accept="image/png,image/jpeg,image/webp" multiple className="text-sm" />
          <input className="input max-w-xs" name="alt" placeholder="Texto alternativo (opcional)" />
          <button className="btn">Subir</button>
        </form>
      </div>

      <form action={deleteProduct.bind(null, id)} className="border-t border-line pt-6">
        <button className="btn-danger">Eliminar producto</button>
        <span className="ml-3 text-xs text-stone-500">Si ya tiene pedidos, archívalo en lugar de borrarlo.</span>
      </form>
    </div>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <span className="label">{label}</span>
      {children}
    </div>
  );
}
