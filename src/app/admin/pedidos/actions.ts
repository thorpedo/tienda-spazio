"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { label, toCents } from "@/lib/format";

const path = (id: string) => `/admin/pedidos/${id}`;

export async function markPaid(id: string, fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_order_paid", {
    p_order_id: id,
    p_reference: String(fd.get("reference") ?? "").trim() || null,
  });
  if (error) {
    const msg = error.message.includes("stock_non_negative") ? "No hay stock suficiente para alguna línea del pedido" : error.message;
    back(path(id), { error: msg });
  }
  revalidatePath("/admin", "layout");
  back(path(id), { ok: "Pedido marcado como pagado y stock descontado" });
}

const NEXT_STATUS: Record<string, string[]> = {
  paid: ["processing", "shipped"],
  processing: ["shipped"],
  shipped: ["delivered"],
};

export async function setStatus(id: string, fd: FormData) {
  await requireStaff();
  const status = String(fd.get("status"));
  const supabase = await createClient();
  const { data: order } = await supabase.from("orders").select("status").eq("id", id).single();
  if (!order || !NEXT_STATUS[order.status]?.includes(status)) {
    back(path(id), { error: `No se puede pasar de "${label("order_status", order?.status)}" a "${label("order_status", status)}"` });
  }

  const patch: Record<string, unknown> = { status };
  if (status === "shipped") {
    patch.carrier = String(fd.get("carrier") ?? "").trim() || null;
    patch.tracking_number = String(fd.get("tracking_number") ?? "").trim() || null;
    patch.shipped_at = new Date().toISOString();
  }
  if (status === "delivered") patch.delivered_at = new Date().toISOString();

  const { error } = await supabase.from("orders").update(patch).eq("id", id);
  if (error) back(path(id), { error: error.message });
  await supabase.from("order_events").insert({
    order_id: id,
    type: "status_change",
    message: `Estado: ${label("order_status", status)}${patch.tracking_number ? ` (${patch.carrier ?? ""} ${patch.tracking_number})` : ""}`,
  });
  // Aquí es donde enviarías el email de "pedido enviado" al cliente.
  revalidatePath("/admin", "layout");
  back(path(id), { ok: "Estado actualizado" });
}

export async function cancelOrder(id: string, fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", {
    p_order_id: id,
    p_reason: String(fd.get("reason") ?? "").trim() || null,
  });
  if (error) back(path(id), { error: error.message });
  revalidatePath("/admin", "layout");
  back(path(id), { ok: "Pedido cancelado. Si estaba pagado, registra el reembolso abajo." });
}

export async function addNote(id: string, fd: FormData) {
  await requireStaff();
  const message = String(fd.get("message") ?? "").trim();
  if (!message) back(path(id), { error: "La nota está vacía" });
  const supabase = await createClient();
  await supabase.from("order_events").insert({ order_id: id, type: "note", message });
  back(path(id), { ok: "Nota añadida" });
}

/**
 * Registra un reembolso. Con pago manual (transferencia, Bizum…) se marca como hecho;
 * cuando conectes Stripe, aquí llamarías a stripe.refunds.create() y guardarías su id
 * en provider_reference.
 */
export async function createRefund(orderId: string, returnTo: string, fd: FormData) {
  await requireStaff();
  const amount = toCents(fd.get("amount"));
  if (!amount || amount <= 0) back(returnTo, { error: "Importe no válido" });
  const supabase = await createClient();
  const returnId = String(fd.get("return_id") || "") || null;
  const { error } = await supabase.from("refunds").insert({
    order_id: orderId,
    return_id: returnId,
    amount_cents: amount,
    method: String(fd.get("method") || "original_payment"),
    status: fd.get("done") === "on" ? "succeeded" : "pending",
    processed_at: fd.get("done") === "on" ? new Date().toISOString() : null,
    reason: String(fd.get("reason") ?? "").trim() || null,
    provider_reference: String(fd.get("provider_reference") ?? "").trim() || null,
  });
  if (error) back(returnTo, { error: error.message.includes("supera") ? error.message : `No se pudo registrar: ${error.message}` });
  if (returnId && fd.get("done") === "on") {
    await supabase.from("returns").update({ status: "refunded" }).eq("id", returnId).eq("status", "received");
  }
  await supabase.from("order_events").insert({ order_id: orderId, type: "refund", message: `Reembolso de ${(amount / 100).toFixed(2)} €` });
  revalidatePath("/admin", "layout");
  back(returnTo, { ok: "Reembolso registrado" });
}

export async function setRefundStatus(refundId: string, returnTo: string, fd: FormData) {
  await requireStaff();
  const status = String(fd.get("status"));
  const supabase = await createClient();
  const { error } = await supabase
    .from("refunds")
    .update({ status, processed_at: status === "succeeded" ? new Date().toISOString() : null })
    .eq("id", refundId);
  if (error) back(returnTo, { error: error.message });
  revalidatePath("/admin", "layout");
  back(returnTo, { ok: "Reembolso actualizado" });
}
