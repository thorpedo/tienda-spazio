"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { availableMethods, createAttempt, loadPaymentSettings, type TpvMethod } from "@/lib/payments";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Nuevo intento de cobro para un pedido que sigue pendiente (tras un pago fallido). */
export async function retryPayment(attemptId: string, fd: FormData) {
  if (!UUID_RE.test(attemptId)) redirect("/carrito");
  const db = createAdminClient();
  const { data: prev } = await db
    .from("payment_attempts")
    .select("order_id, status, orders!inner(id, number, total_cents, status, payment_provider)")
    .eq("id", attemptId)
    .maybeSingle();
  const order = prev?.orders as unknown as { id: string; number: number; total_cents: number; status: string; payment_provider: string } | undefined;
  if (!prev || !order || order.status !== "pending" || order.payment_provider !== "getnet") redirect(`/pago/resultado?a=${attemptId}`);

  const methods = availableMethods(await loadPaymentSettings(db));
  const method = String(fd.get("method")) as TpvMethod;
  if (!(method === "card" && methods.card) && !(method === "bizum" && methods.bizum)) redirect(`/pago/resultado?a=${attemptId}&ko=1`);

  // Límite sencillo: como mucho 10 intentos por pedido
  const { count } = await db.from("payment_attempts").select("id", { count: "exact", head: true }).eq("order_id", order.id);
  if ((count ?? 0) >= 10) redirect(`/pago/resultado?a=${attemptId}&ko=1&max=1`);

  const id = await createAttempt(db, order, method, methods.testMode);
  redirect(id ? `/pago/${id}` : `/pago/resultado?a=${attemptId}&ko=1`);
}
