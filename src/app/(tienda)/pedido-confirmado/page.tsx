import Link from "next/link";
import { ClearCart } from "@/components/cart";
import type { SP } from "@/components/flash";
import { getStoreSettings } from "@/lib/settings";
import { NO_INDEX } from "@/lib/seo";

export const metadata = { title: "Pedido recibido", robots: NO_INDEX };

// Pedidos con pago manual (transferencia). Los pagos por TPV terminan en /pago/resultado.
export default async function Confirmed({ searchParams }: { searchParams: SP }) {
  const { n } = await searchParams;
  const { payments } = await getStoreSettings();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <ClearCart />
      <h1 className="h1 mb-4">Gracias por tu pedido</h1>
      <p className="mb-2 text-sm">Pedido nº <strong>#{n}</strong></p>
      {payments.manualInstructions ? (
        <p className="mb-8 whitespace-pre-line border border-line p-4 text-left text-sm text-stone-700">
          {payments.manualInstructions.replaceAll("{pedido}", `#${n}`)}
        </p>
      ) : (
        <p className="mb-8 text-sm text-stone-600">
          Te escribiremos con las instrucciones de pago. En cuanto lo recibamos, prepararemos tu envío.
        </p>
      )}
      <Link href="/cuenta" className="underline text-sm">Ver mis pedidos</Link>
    </div>
  );
}
