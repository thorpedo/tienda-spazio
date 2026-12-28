import { centsToInput } from "@/lib/format";
import { EnumSelect } from "@/components/select";
import { rateText } from "@/lib/shipping";
import type { ShippingType } from "@/lib/shipping-types";

type Product = {
  name?: string; slug?: string; description?: string | null; status?: string; category_id?: string | null; shipping_type_id?: string | null;
  base_price_cents?: number; compare_at_cents?: number | null; tax_rate?: number;
  seo_title?: string | null; seo_description?: string | null;
};

export function ProductFields({
  product = {},
  categories,
  shippingTypes,
}: {
  product?: Product;
  categories: { id: string; name: string }[];
  shippingTypes: ShippingType[];
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <label className="label">Nombre</label>
        <input className="input" name="name" defaultValue={product.name} required />
      </div>
      <div>
        <label className="label">URL (slug)</label>
        <input className="input" name="slug" defaultValue={product.slug} placeholder="se genera desde el nombre" />
      </div>
      <div>
        <label className="label">Estado</label>
        <EnumSelect group="product_status" name="status" defaultValue={product.status ?? "draft"} />
        <p className="mt-1 text-xs text-stone-500">Solo los productos activos se ven en la tienda.</p>
      </div>
      <div className="md:col-span-2">
        <label className="label">Descripción</label>
        <textarea className="input min-h-32" name="description" defaultValue={product.description ?? ""} />
      </div>
      <div>
        <label className="label">Precio (€, IVA incluido)</label>
        <input className="input" name="price" inputMode="decimal" defaultValue={centsToInput(product.base_price_cents)} required />
      </div>
      <div>
        <label className="label">Precio tachado (opcional)</label>
        <input className="input" name="compare_at" inputMode="decimal" defaultValue={centsToInput(product.compare_at_cents)} />
      </div>
      <div>
        <label className="label">IVA %</label>
        <input className="input" name="tax_rate" inputMode="decimal" defaultValue={product.tax_rate ?? 21} />
      </div>
      <div>
        <label className="label">Categoría</label>
        <select className="input" name="category_id" defaultValue={product.category_id ?? ""}>
          <option value="">Sin categoría</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
      <div className="md:col-span-2">
        <label className="label">Tipo de envío</label>
        <select className="input" name="shipping_type_id" defaultValue={product.shipping_type_id ?? ""}>
          {shippingTypes.filter((t) => t.isDefault).map((t) => (
            <option key="default" value="">Predeterminado: {t.name} ({rateText(t)})</option>
          ))}
          {shippingTypes.map((t) => (
            <option key={t.id} value={t.id}>{t.name} ({rateText(t)})</option>
          ))}
        </select>
        <p className="mt-1 text-xs text-stone-500">Los tipos y sus precios se cambian en Ajustes → Envíos.</p>
      </div>
      <div>
        <label className="label">Título SEO</label>
        <input className="input" name="seo_title" defaultValue={product.seo_title ?? ""} />
      </div>
      <div>
        <label className="label">Descripción SEO</label>
        <input className="input" name="seo_description" defaultValue={product.seo_description ?? ""} />
      </div>
    </div>
  );
}
