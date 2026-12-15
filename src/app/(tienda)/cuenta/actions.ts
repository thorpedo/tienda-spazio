"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { RETURN_WINDOW_DAYS } from "@/lib/legal";

export async function requestReturn(orderId: string, fd: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const path = `/cuenta/pedidos/${orderId}`;

  const { data: order } = await supabase
    .from("orders")
    .select("id, status, delivered_at, shipped_at, order_items(id, quantity)")
    .eq("id", orderId)
    .single();
  if (!order || !["shipped", "delivered"].includes(order.status)) back(path, { error: "Este pedido aún no admite devoluciones" });
  const since = order.delivered_at ?? order.shipped_at;
  if (since && Date.now() - new Date(since).getTime() > RETURN_WINDOW_DAYS * 86400000) {
    back(path, { error: `El plazo de devolución es de ${RETURN_WINDOW_DAYS} días` });
  }

  const items = (order.order_items as { id: string; quantity: number }[])
    .map((it) => ({
      order_item_id: it.id,
      quantity: Math.min(Number(fd.get(`qty_${it.id}`) || 0), it.quantity),
      reason: String(fd.get(`reason_${it.id}`) || "other"),
      reason_detail: String(fd.get(`detail_${it.id}`) ?? "").trim() || null,
    }))
    .filter((i) => i.quantity > 0);
  if (!items.length) back(path, { error: "Indica cuántas unidades quieres devolver" });

  const { data: ret, error } = await supabase
    .from("returns")
    .insert({ order_id: orderId, customer_id: user.id, customer_note: String(fd.get("note") ?? "").trim() || null })
    .select("id")
    .single();
  if (error) back(path, { error: "No se pudo crear la devolución" });

  const { error: iErr } = await supabase.from("return_items").insert(items.map((i) => ({ ...i, return_id: ret.id })));
  if (iErr) {
    // La solicitud queda sin líneas; el equipo la verá vacía y la rechazará.
    back(path, { error: iErr.message.includes("devolver") ? iErr.message : "No se pudo crear la devolución" });
  }
  back(path, { ok: "Hemos recibido tu solicitud de devolución. Te escribiremos con los pasos." });
}

export async function openIncident(orderId: string | null, fd: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const subject = String(fd.get("subject") ?? "").trim();
  const body = String(fd.get("body") ?? "").trim();
  const from = orderId ? `/cuenta/pedidos/${orderId}` : "/cuenta";
  if (!subject || !body) back(from, { error: "Cuéntanos qué ha pasado" });
  const { data, error } = await supabase
    .from("incidents")
    .insert({ order_id: orderId, customer_id: user.id, email: user.email, subject, type: String(fd.get("type") || "other") })
    .select("id")
    .single();
  if (error) back(from, { error: "No se pudo abrir la incidencia" });
  await supabase.from("incident_messages").insert({ incident_id: data.id, body });
  redirect(`/cuenta/incidencias/${data.id}?ok=Incidencia+enviada`);
}

export async function customerReply(incidentId: string, fd: FormData) {
  await requireUser();
  const body = String(fd.get("body") ?? "").trim();
  const path = `/cuenta/incidencias/${incidentId}`;
  if (!body) back(path, { error: "El mensaje está vacío" });
  const supabase = await createClient();
  const { error } = await supabase.from("incident_messages").insert({ incident_id: incidentId, body });
  if (error) back(path, { error: "No se pudo enviar" });
  back(path, { ok: "Mensaje enviado" });
}
