import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStoreSettings } from "@/lib/settings";
import { attemptUrls } from "@/lib/payments";
import { redirectForm, tpvConfig } from "@/lib/redsys";
import { OrderTotals } from "@/components/order-totals";
import { AutoSubmit } from "./auto-submit";

export const metadata = { title: "Redirigiendo al pago", robots: { index: false } };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Prepara el formulario firmado para la página de pago del banco y lo envía solo.
export default async function PayPage({ params }: PageProps<"/pago/[id]">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const db = createAdminClient();
  const { data: attempt } = await db
    .from("payment_attempts")
    .select("id, tpv_order, method, test_mode, amount_cents, status, orders!inner(number, status, subtotal_cents, shipping_cents, tax_cents)")
    .eq("id", id)
    .maybeSingle();
  if (!attempt) notFound();
  const order = attempt.orders as unknown as { number: number; status: string; subtotal_cents: number; shipping_cents: number; tax_cents: number };
  if (attempt.status !== "pending" || order.status !== "pending") redirect(`/pago/resultado?a=${id}`);

  const config = tpvConfig(attempt.test_mode);
  if (!config) redirect(`/pago/resultado?a=${id}&ko=1`);
  const settings = await getStoreSettings();
  // Solo ASCII: el texto lo pinta la página del banco y no todos los TPV aceptan acentos o el símbolo €
  const eur = (cents: number) => `${(cents / 100).toFixed(2).replace(".", ",")} EUR`;
  const form = redirectForm(config, {
    tpvOrder: attempt.tpv_order,
    amountCents: attempt.amount_cents,
    method: attempt.method as "card" | "bizum",
    description: `Pedido #${order.number}: productos ${eur(order.subtotal_cents)}, gastos de envio ${eur(order.shipping_cents)}, IVA incluido ${eur(order.tax_cents)}`,
    merchantName: settings.storeName,
    ...(await attemptUrls(id)),
  });

  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="h1 mb-4">Te llevamos al pago</h1>
      <p className="mb-4 text-sm text-stone-600">Pedido #{order.number}</p>
      <OrderTotals subtotalCents={order.subtotal_cents} shippingCents={order.shipping_cents} taxCents={order.tax_cents} totalCents={attempt.amount_cents} />
      <p className="mb-8 text-sm text-stone-600">Si no pasa nada en unos segundos, pulsa el botón.</p>
      <AutoSubmit action={form.action} fields={form.fields} />
    </div>
  );
}
