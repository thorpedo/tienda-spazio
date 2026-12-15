import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStoreSettings } from "@/lib/settings";
import { attemptUrls } from "@/lib/payments";
import { redirectForm, tpvConfig } from "@/lib/redsys";
import { euros } from "@/lib/format";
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
    .select("id, tpv_order, method, test_mode, amount_cents, status, orders!inner(number, status)")
    .eq("id", id)
    .maybeSingle();
  if (!attempt) notFound();
  const order = attempt.orders as unknown as { number: number; status: string };
  if (attempt.status !== "pending" || order.status !== "pending") redirect(`/pago/resultado?a=${id}`);

  const config = tpvConfig(attempt.test_mode);
  if (!config) redirect(`/pago/resultado?a=${id}&ko=1`);
  const settings = await getStoreSettings();
  const form = redirectForm(config, {
    tpvOrder: attempt.tpv_order,
    amountCents: attempt.amount_cents,
    method: attempt.method as "card" | "bizum",
    description: `Pedido #${order.number}`,
    merchantName: settings.storeName,
    ...(await attemptUrls(id)),
  });

  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="h1 mb-4">Te llevamos al pago</h1>
      <p className="mb-8 text-sm text-stone-600">
        Pedido #{order.number} · {euros(attempt.amount_cents)}. Si no pasa nada en unos segundos, pulsa el botón.
      </p>
      <AutoSubmit action={form.action} fields={form.fields} />
    </div>
  );
}
