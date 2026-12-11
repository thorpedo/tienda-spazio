import { createClient } from "@/lib/supabase/server";
import { getStoreSettings } from "@/lib/settings";
import { buildReceiptPdf, type ReceiptOrder } from "@/lib/receipt";

// Recibo en PDF. Sirve al cliente dueño del pedido y al equipo:
// la consulta va con la sesión del usuario, así que RLS decide quién puede verlo.
export async function GET(_req: Request, ctx: RouteContext<"/cuenta/pedidos/[id]/recibo">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new Response("Inicia sesión para descargar el recibo", { status: 401 });

  const { data: order } = await supabase
    .from("orders")
    .select("number, email, created_at, paid_at, status, payment_status, payment_reference, invoice_number, invoiced_at, subtotal_cents, shipping_cents, discount_cents, tax_cents, total_cents, refunded_cents, shipping_address, order_items(product_name, sku, options, unit_price_cents, quantity, total_cents), refunds(amount_cents, status, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!order) return new Response("Pedido no encontrado", { status: 404 });
  if (order.payment_status === "unpaid" || order.payment_status === "failed") {
    return new Response("El recibo estará disponible cuando el pedido esté pagado", { status: 409 });
  }

  const bytes = await buildReceiptPdf(order as ReceiptOrder, await getStoreSettings());
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${order.invoice_number ? `factura-${order.invoice_number}` : `recibo-pedido-${order.number}`}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
