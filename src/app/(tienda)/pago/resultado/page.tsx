import Link from "next/link";
import { notFound } from "next/navigation";
import { ClearCart } from "@/components/cart";
import type { SP } from "@/components/flash";
import { createAdminClient } from "@/lib/supabase/admin";
import { availableMethods, loadPaymentSettings, processTpvResult } from "@/lib/payments";
import { OrderTotals } from "@/components/order-totals";
import { retryPayment } from "../actions";

export const metadata = { title: "Resultado del pago", robots: { index: false } };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaymentResult({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const id = one(sp.a);
  if (!UUID_RE.test(id)) notFound();

  // Si el TPV devuelve el resultado firmado en la URL, lo aplicamos ya
  // (la notificación por detrás hace lo mismo; procesarlo dos veces no tiene efecto).
  const mp = one(sp.Ds_MerchantParameters);
  const sig = one(sp.Ds_Signature);
  if (mp && sig) await processTpvResult(mp, sig, one(sp.Ds_SignatureVersion) || null, "return");

  const db = createAdminClient();
  const { data: attempt } = await db
    .from("payment_attempts")
    .select("status, method, amount_cents, orders!inner(number, status, payment_status, subtotal_cents, shipping_cents, tax_cents)")
    .eq("id", id)
    .maybeSingle();
  if (!attempt) notFound();
  const order = attempt.orders as unknown as {
    number: number; status: string; payment_status: string; subtotal_cents: number; shipping_cents: number; tax_cents: number;
  };
  const ko = one(sp.ko) === "1";

  if (order.payment_status !== "unpaid" && attempt.status === "authorized") {
    return (
      <Box title="¡Pago recibido!">
        <ClearCart />
        <p className="mb-4 text-sm">Pedido nº <strong>#{order.number}</strong></p>
        <OrderTotals subtotalCents={order.subtotal_cents} shippingCents={order.shipping_cents} taxCents={order.tax_cents} totalCents={attempt.amount_cents} />
        <p className="mb-8 text-sm text-stone-600">Gracias por tu compra. Prepararemos tu envío enseguida.</p>
        <Link href="/cuenta" className="text-sm underline">Ver mis pedidos</Link>
      </Box>
    );
  }

  if (attempt.status === "refunded_auto") {
    return (
      <Box title="No hemos podido completar el pedido">
        <ClearCart />
        <p className="mb-8 text-sm text-stone-600">
          El pago llegó cuando algún artículo ya se había agotado. Te hemos devuelto el importe automáticamente
          (puede tardar unos días en verse en tu cuenta). Disculpa las molestias.
        </p>
        <Link href="/tienda" className="text-sm underline">Volver a la tienda</Link>
      </Box>
    );
  }

  if (attempt.status === "denied" || (ko && attempt.status === "pending") || order.status !== "pending") {
    const methods = availableMethods(await loadPaymentSettings(db));
    const canRetry = order.status === "pending" && one(sp.max) !== "1" && (methods.card || methods.bizum);
    return (
      <Box title="El pago no se ha completado">
        <p className="mb-6 text-sm text-stone-600">
          {order.status === "pending"
            ? `No se ha cobrado nada. Tu pedido #${order.number} sigue reservado unas horas: puedes volver a intentarlo.`
            : `El pedido #${order.number} se ha cancelado porque no se completó el pago.`}
        </p>
        {canRetry && (
          <form action={retryPayment.bind(null, id)} className="mb-6 flex flex-wrap justify-center gap-3">
            {methods.card && <button name="method" value="card" className="btn">Pagar con tarjeta</button>}
            {methods.bizum && <button name="method" value="bizum" className="btn-ghost">Pagar con Bizum</button>}
          </form>
        )}
        <Link href="/carrito" className="text-sm underline">Volver al carrito</Link>
      </Box>
    );
  }

  return (
    <Box title="Estamos confirmando el pago">
      <ClearCart />
      {/* Se recarga sola hasta que llega la confirmación del banco */}
      <meta httpEquiv="refresh" content="5" />
      <p className="mb-2 text-sm">Pedido nº <strong>#{order.number}</strong></p>
      <p className="mb-8 text-sm text-stone-600">
        En cuanto el banco nos lo confirme verás aquí el resultado. No hace falta que pagues otra vez.
      </p>
      <Link href="/cuenta" className="text-sm underline">Ver mis pedidos</Link>
    </Box>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="h1 mb-4">{title}</h1>
      {children}
    </div>
  );
}
