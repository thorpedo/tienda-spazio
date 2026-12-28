import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { centsToInput } from "@/lib/format";
import { loadShippingTypes, type ShippingType } from "@/lib/shipping-types";
import { createShippingType, deleteShippingType, makeDefaultShippingType, updateShippingType } from "./actions";

export const metadata = { title: "Envíos" };

export default async function ShippingSettingsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireAdmin();
  const supabase = await createClient();
  const [types, { data: products }] = await Promise.all([
    loadShippingTypes(supabase),
    supabase.from("products").select("shipping_type_id").not("shipping_type_id", "is", null),
  ]);
  const uses = (id: string) => (products ?? []).filter((p) => p.shipping_type_id === id).length;

  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/admin/ajustes" className="text-xs text-stone-500 underline">← Ajustes</Link>
      <h1 className="h1 mt-2 mb-2">Envíos</h1>
      <p className="mb-6 text-sm text-stone-500">
        Crea los tipos de envío que necesites y elige el de cada producto en su ficha. Los productos sin tipo propio usan
        el predeterminado. Si un pedido mezcla tipos, se cobra un solo envío: el más caro.
      </p>

      <div className="space-y-4">
        {types.map((t) => (
          <section key={t.id} className="card">
            <form action={updateShippingType.bind(null, t.id)}>
              <RateFields type={t} />
              <button className="btn-ghost mt-4">Guardar</button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-4 text-xs text-stone-500">
              {t.isDefault ? (
                <span className="text-emerald-700">Predeterminado</span>
              ) : (
                <>
                  <form action={makeDefaultShippingType.bind(null, t.id)}>
                    <button className="underline">Hacer predeterminado</button>
                  </form>
                  <form action={deleteShippingType.bind(null, t.id)}>
                    <button className="text-red-700 underline">Borrar</button>
                  </form>
                </>
              )}
              <span className="ml-auto">{uses(t.id) === 1 ? "1 producto lo tiene asignado" : `${uses(t.id)} productos lo tienen asignado`}</span>
            </div>
          </section>
        ))}
      </div>

      <form action={createShippingType} className="card mt-8">
        <h2 className="h2">Nuevo tipo de envío</h2>
        <RateFields />
        <button className="btn mt-4">Crear</button>
      </form>
      <p className="mt-2 text-xs text-stone-500">
        Precios con IVA incluido. Para envíos gratis o productos que no se envían (por ejemplo, cursos), pon 0 en el precio.
        Los cambios valen para los pedidos nuevos.
      </p>
    </div>
  );
}

function RateFields({ type }: { type?: ShippingType }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem_10rem]">
      <label>
        <span className="label">Nombre</span>
        <input className="input" name="name" maxLength={60} defaultValue={type?.name} placeholder="Paquete grande" required />
      </label>
      <label>
        <span className="label">Precio (€)</span>
        <input className="input" name="price" inputMode="decimal" defaultValue={centsToInput(type?.priceCents)} placeholder="9,90" required />
      </label>
      <label>
        <span className="label">Gratis desde (€)</span>
        <input className="input" name="free_from" inputMode="decimal" defaultValue={centsToInput(type?.freeFromCents)} placeholder="Nunca" />
      </label>
    </div>
  );
}
