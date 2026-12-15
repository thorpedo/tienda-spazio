import "server-only";
import { randomInt } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { paymentSettingsFrom, type PaymentSettings } from "@/lib/settings";
import { siteUrl } from "@/lib/site-url";
import { isAuthorized, peekOrder, refund, tpvConfig, verify } from "@/lib/redsys";

type Db = ReturnType<typeof createAdminClient>;
export type TpvMethod = "card" | "bizum";

/** Ajustes de pago leídos con la clave secret (para el checkout y el TPV). */
export async function loadPaymentSettings(db: Db = createAdminClient()): Promise<PaymentSettings> {
  const { data } = await db.from("store_settings").select("*").maybeSingle();
  return paymentSettingsFrom(data);
}

/** Métodos que se ofrecen ahora mismo al cliente. El TPV solo si sus credenciales están puestas. */
export function availableMethods(s: PaymentSettings) {
  const tpv = s.tpvEnabled && tpvConfig(s.tpvTestMode) !== null;
  return { card: tpv, bizum: tpv && s.bizumEnabled, manual: s.manualEnabled || !tpv, testMode: tpv && s.tpvTestMode };
}

/** Nº de operación para el TPV: 8 cifras del pedido + 4 aleatorias (único por intento). */
function newTpvOrder(orderNumber: number) {
  return String(orderNumber).padStart(8, "0").slice(-8) + String(randomInt(0, 10000)).padStart(4, "0");
}

/** Crea un intento de cobro para un pedido pendiente y devuelve su id. */
export async function createAttempt(db: Db, order: { id: string; number: number; total_cents: number }, method: TpvMethod, testMode: boolean) {
  for (let i = 0; i < 3; i++) {
    const { data, error } = await db
      .from("payment_attempts")
      .insert({ order_id: order.id, tpv_order: newTpvOrder(order.number), method, test_mode: testMode, amount_cents: order.total_cents })
      .select("id")
      .single();
    if (!error) return data.id as string;
    if (error.code !== "23505") break; // solo reintenta si el nº de operación ya existía
  }
  return null;
}

/** URLs que se mandan al TPV para un intento. */
export async function attemptUrls(attemptId: string) {
  const base = await siteUrl();
  return {
    notifyUrl: `${base}/api/pagos/getnet`,
    okUrl: `${base}/pago/resultado?a=${attemptId}`,
    koUrl: `${base}/pago/resultado?a=${attemptId}&ko=1`,
  };
}

export type TpvOutcome = "paid" | "denied" | "refunded" | "duplicate" | "invalid";

/**
 * Procesa una respuesta firmada del TPV (notificación online o parámetros
 * en la URL de vuelta). Es idempotente: si llega dos veces, la segunda no hace nada.
 */
export async function processTpvResult(
  merchantParameters: string,
  signature: string,
  signatureVersion: string | null,
  source: "notification" | "return",
): Promise<TpvOutcome> {
  const tpvOrder = peekOrder(merchantParameters);
  if (!tpvOrder) return "invalid";
  const db = createAdminClient();
  const { data: attempt } = await db
    .from("payment_attempts")
    .select("id, order_id, tpv_order, test_mode, amount_cents, status, method")
    .eq("tpv_order", tpvOrder)
    .maybeSingle();
  if (!attempt) return "invalid";

  const config = tpvConfig(attempt.test_mode);
  if (!config) return "invalid";
  const params = verify(config, merchantParameters, signature, signatureVersion);
  if (!params) return "invalid";
  if (params.ds_merchantcode && params.ds_merchantcode !== config.merchantCode) return "invalid";
  if (params.ds_transactiontype && !["0", ""].includes(params.ds_transactiontype)) return "duplicate"; // avisos de devoluciones, etc.

  if (source === "notification") {
    await db.from("store_settings").update({ tpv_last_notification_at: new Date().toISOString() }).eq("id", true);
  }

  const response = params.ds_response;
  const amountOk = Number(params.ds_amount) === attempt.amount_cents && (!params.ds_currency || params.ds_currency === "978");

  if (!isAuthorized(response)) {
    const { data: changed } = await db
      .from("payment_attempts")
      .update({ status: "denied", response_code: response || null })
      .eq("id", attempt.id)
      .eq("status", "pending")
      .select("id");
    if (changed?.length) {
      await db.from("order_events").insert({
        order_id: attempt.order_id,
        type: "payment",
        message: `Pago con ${attempt.method === "bizum" ? "Bizum" : "tarjeta"} no completado (código ${response || "?"})`,
      });
    }
    return changed?.length ? "denied" : "duplicate";
  }

  // Autorizado: lo marcamos primero en el intento (sirve de candado frente a avisos repetidos)
  const { data: claimed } = await db
    .from("payment_attempts")
    .update({ status: "authorized", response_code: response, authorization_code: params.ds_authorisationcode || null })
    .eq("id", attempt.id)
    .eq("status", "pending")
    .select("id");
  if (!claimed?.length) return "duplicate";

  if (!amountOk) {
    return autoRefund(db, attempt, Number(params.ds_amount) || attempt.amount_cents, "el importe cobrado no coincide con el pedido");
  }

  const method = attempt.method === "bizum" ? "Bizum" : "tarjeta";
  const reference = `Getnet ${attempt.tpv_order}${params.ds_authorisationcode ? ` · aut. ${params.ds_authorisationcode}` : ""} (${method}${attempt.test_mode ? ", PRUEBAS" : ""})`;
  const { error } = await db.rpc("mark_order_paid", { p_order_id: attempt.order_id, p_reference: reference });
  if (!error) return "paid";

  const reason = error.message.includes("stock_non_negative")
    ? "no quedaba stock al llegar el pago"
    : "el pedido ya estaba pagado o cancelado al llegar el pago";
  return autoRefund(db, attempt, attempt.amount_cents, reason);
}

/** Devuelve automáticamente un cobro que no se puede aplicar al pedido. */
async function autoRefund(
  db: Db,
  attempt: { id: string; order_id: string; tpv_order: string; test_mode: boolean },
  amountCents: number,
  reason: string,
): Promise<TpvOutcome> {
  const config = tpvConfig(attempt.test_mode);
  const result = config ? await refund(config, attempt.tpv_order, amountCents) : ({ ok: false, error: "Sin credenciales del TPV" } as const);

  const { data: order } = await db.from("orders").select("status, total_cents, refunded_cents").eq("id", attempt.order_id).single();
  if (order?.status === "pending") {
    await db.rpc("cancel_order", { p_order_id: attempt.order_id, p_reason: reason });
  }

  if (result.ok) {
    await db.from("payment_attempts").update({ status: "refunded_auto" }).eq("id", attempt.id);
  }
  // Se registra el reembolso solo si cabe en el total (el pedido ya pudo pagarse por otro intento)
  const room = (order?.total_cents ?? 0) - (order?.refunded_cents ?? 0);
  if (room >= amountCents) {
    await db.from("refunds").insert({
      order_id: attempt.order_id,
      amount_cents: amountCents,
      method: "original_payment",
      status: result.ok ? "succeeded" : "pending",
      processed_at: result.ok ? new Date().toISOString() : null,
      reason: `Devolución automática: ${reason}`,
      provider_reference: `Getnet ${attempt.tpv_order}`,
    });
  }
  await db.from("order_events").insert({
    order_id: attempt.order_id,
    type: "refund",
    message: result.ok
      ? `Pago ${attempt.tpv_order} devuelto automáticamente: ${reason}`
      : `ATENCIÓN: pago ${attempt.tpv_order} recibido pero ${reason} y no se pudo devolver solo (${result.error}). Devuélvelo desde el portal del TPV.`,
  });
  return "refunded";
}
