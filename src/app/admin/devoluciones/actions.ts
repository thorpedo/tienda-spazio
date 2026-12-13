"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { label } from "@/lib/format";

const path = (id: string) => `/admin/devoluciones/${id}`;

const ALLOWED: Record<string, string[]> = {
  requested: ["approved", "rejected"],
  approved: ["rejected"],
  received: ["closed"],
  refunded: ["closed"],
  rejected: ["closed"],
};

export async function setReturnStatus(id: string, fd: FormData) {
  await requireStaff();
  const status = String(fd.get("status"));
  const supabase = await createClient();
  const { data: r } = await supabase.from("returns").select("status, order_id, number").eq("id", id).single();
  if (!r || !ALLOWED[r.status]?.includes(status)) {
    back(path(id), { error: `No se puede pasar de "${label("return_status", r?.status)}" a "${label("return_status", status)}"` });
  }
  const patch: Record<string, unknown> = { status };
  if (status === "approved") patch.approved_at = new Date().toISOString();
  if (status === "closed") patch.closed_at = new Date().toISOString();
  const { error } = await supabase.from("returns").update(patch).eq("id", id);
  if (error) back(path(id), { error: error.message });
  await supabase.from("order_events").insert({
    order_id: r.order_id,
    type: "return",
    message: `Devolución ${r.number}: ${label("return_status", status)}`,
  });
  // Aquí enviarías al cliente el email con las instrucciones / etiqueta de devolución.
  revalidatePath("/admin", "layout");
  back(path(id), { ok: "Devolución actualizada" });
}

export async function saveReturnDetails(id: string, fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase
    .from("returns")
    .update({ return_tracking: String(fd.get("return_tracking") ?? "").trim().slice(0, 100) || null })
    .eq("id", id);
  if (error) back(path(id), { error: error.message });
  const note = String(fd.get("internal_note") ?? "").trim();
  const { error: nErr } = note
    ? await supabase.from("return_internal_notes").upsert({ return_id: id, note })
    : await supabase.from("return_internal_notes").delete().eq("return_id", id);
  if (nErr) back(path(id), { error: nErr.message });
  back(path(id), { ok: "Guardado" });
}

export async function setItemCondition(returnId: string, itemId: string, fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase
    .from("return_items")
    .update({ condition: String(fd.get("condition")) })
    .eq("id", itemId)
    .eq("restocked", false);
  if (error) back(path(returnId), { error: error.message });
  back(path(returnId), { ok: "Estado de la prenda guardado" });
}

export async function receiveReturn(id: string) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_return", { p_return_id: id });
  if (error) back(path(id), { error: error.message });
  revalidatePath("/admin", "layout");
  back(path(id), { ok: "Devolución recibida. Lo revendible ha vuelto al stock." });
}
