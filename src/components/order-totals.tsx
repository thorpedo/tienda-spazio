import { euros } from "@/lib/format";

type Totals = { subtotalCents: number; shippingCents: number; taxCents: number; totalCents: number };

/** Desglose de lo que se cobra: productos, envío, total y el IVA que lleva dentro. */
export function OrderTotals({ subtotalCents, shippingCents, taxCents, totalCents }: Totals) {
  return (
    <dl className="mb-6 grid grid-cols-2 gap-1 border-y border-line py-4 text-left text-sm">
      <dt className="text-stone-500">Productos</dt><dd className="text-right">{euros(subtotalCents)}</dd>
      <dt className="text-stone-500">Gastos de envío</dt><dd className="text-right">{shippingCents ? euros(shippingCents) : "Gratis"}</dd>
      <dt className="font-medium">Total (IVA incl.)</dt><dd className="text-right font-medium">{euros(totalCents)}</dd>
      <TaxRows taxCents={taxCents} totalCents={totalCents} />
    </dl>
  );
}

/** Filas de base imponible e IVA, para dentro de un <dl> de dos columnas. */
export function TaxRows({ taxCents, totalCents }: { taxCents: number; totalCents: number }) {
  return (
    <>
      <dt className="text-xs text-stone-500">Base imponible</dt><dd className="text-right text-xs text-stone-500">{euros(totalCents - taxCents)}</dd>
      <dt className="text-xs text-stone-500">IVA incluido</dt><dd className="text-right text-xs text-stone-500">{euros(taxCents)}</dd>
    </>
  );
}
