import { euros } from "@/lib/format";

/** Desglose de lo que se cobra: productos, envío y total. */
export function OrderTotals({ subtotalCents, shippingCents, totalCents }: { subtotalCents: number; shippingCents: number; totalCents: number }) {
  return (
    <dl className="mb-6 grid grid-cols-2 gap-1 border-y border-line py-4 text-left text-sm">
      <dt className="text-stone-500">Productos</dt><dd className="text-right">{euros(subtotalCents)}</dd>
      <dt className="text-stone-500">Gastos de envío</dt><dd className="text-right">{shippingCents ? euros(shippingCents) : "Gratis"}</dd>
      <dt className="font-medium">Total (IVA incl.)</dt><dd className="text-right font-medium">{euros(totalCents)}</dd>
    </dl>
  );
}
