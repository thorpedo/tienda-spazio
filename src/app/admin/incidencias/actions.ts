"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";

const path = (id: string) => `/admin/incidencias/${id}`;

export async function createIncident(fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const orderId = String(fd.get("order_id") || "") || null;
  let customerId: string | null = null;
  let email = String(fd.get("email") ?? "").trim() || null;
  if (orderId) {
    const { data: o } = await supabase.from("orders").select("customer_id, email").eq("id", orderId).single();
    customerId = o?.customer_id ?? null;
    email = email ?? o?.email ?? null;
  }
  const subject = String(fd.get("subject") ?? "").trim();
  if (!subject) back(`/admin/incidencias/nueva${orderId ? `?pedido=${orderId}` : ""}`, { error: "Pon un asunto" });

  const { data, error } = await supabase
    .from("incidents")
    .insert({
      order_id: orderId,
      customer_id: customerId,
      email,
      subject,
      type: String(fd.get("type") || "other"),
      priority: String(fd.get("priority") || "normal"),
    })
    .select("id")
    .single();
  if (error) back("/admin/incidencias/nueva", { error: error.message });
  const body = String(fd.get("body") ?? "").trim();
  if (body) await supabase.from("incident_messages").insert({ incident_id: data.id, body, is_internal: true });
  revalidatePath("/admin", "layout");
  redirect(`${path(data.id)}?ok=Incidencia+creada`);
}

export async function updateIncident(id: string, fd: FormData) {
  const staff = await requireStaff();
  const supabase = await createClient();
  const status = String(fd.get("status"));
  const assign = String(fd.get("assigned_to") ?? "");
  const { error } = await supabase
    .from("incidents")
    .update({
      status,
      priority: String(fd.get("priority")),
      type: String(fd.get("type")),
      assigned_to: assign === "me" ? staff.id : assign || null,
      resolved_at: ["resolved", "closed"].includes(status) ? new Date().toISOString() : null,
    })
    .eq("id", id);
  if (error) back(path(id), { error: error.message });
  revalidatePath("/admin", "layout");
  back(path(id), { ok: "Incidencia actualizada" });
}

export async function replyIncident(id: string, fd: FormData) {
  await requireStaff();
  const body = String(fd.get("body") ?? "").trim();
  if (!body) back(path(id), { error: "El mensaje está vacío" });
  const internal = fd.get("is_internal") === "on";
  const supabase = await createClient();
  const { error } = await supabase.from("incident_messages").insert({ incident_id: id, body, is_internal: internal });
  if (error) back(path(id), { error: error.message });
  if (!internal) {
    await supabase.from("incidents").update({ status: "waiting_customer" }).eq("id", id).in("status", ["open", "in_progress"]);
    // Aquí enviarías un email al cliente avisando de la respuesta.
  }
  back(path(id), { ok: internal ? "Nota interna añadida" : "Respuesta enviada" });
}
