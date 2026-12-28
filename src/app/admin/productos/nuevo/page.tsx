import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { loadShippingTypes } from "@/lib/shipping-types";
import { ProductFields } from "../product-form";
import { createProduct } from "../actions";

export const metadata = { title: "Nuevo producto" };

export default async function NewProduct({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: categories }, shippingTypes] = await Promise.all([
    supabase.from("categories").select("id, name").order("position"),
    loadShippingTypes(supabase),
  ]);
  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6">Nuevo producto</h1>
      <form action={createProduct} className="card space-y-6">
        <ProductFields categories={categories ?? []} shippingTypes={shippingTypes} />
        <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
          <div>
            <label className="label">SKU</label>
            <input className="input" name="sku" placeholder="Si tiene tallas/colores, añádelas después" />
          </div>
          <div>
            <label className="label">Stock inicial</label>
            <input className="input" name="initial_stock" type="number" min={0} defaultValue={0} />
          </div>
        </div>
        <button className="btn">Crear producto</button>
      </form>
    </div>
  );
}
