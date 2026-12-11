import Link from "next/link";
import { ClearCart } from "@/components/cart";
import type { SP } from "@/components/flash";

export const metadata = { title: "Pedido recibido" };

export default async function Confirmed({ searchParams }: { searchParams: SP }) {
  const { n } = await searchParams;
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <ClearCart />
      <h1 className="h1 mb-4">Gracias por tu pedido</h1>
      <p className="mb-2 text-sm">Pedido nº <strong>#{n}</strong></p>
      <p className="mb-8 text-sm text-stone-600">
        Te escribiremos con las instrucciones de pago. En cuanto lo recibamos, prepararemos tu envío.
      </p>
      <Link href="/cuenta" className="underline text-sm">Ver mis pedidos</Link>
    </div>
  );
}
