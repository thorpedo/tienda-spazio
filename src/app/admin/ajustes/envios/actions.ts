"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { toCents } from "@/lib/format";

const PATH = "/admin/ajustes/envios";
const MAX_CENTS = 1_000_000; // 10.000 €

function rateFields(fd: FormData) {
  const name = String(fd.get("name") ?? "").trim();
  const price = toCents(fd.get("price"));
  const freeRaw = String(fd.get("free_from") ?? "").trim();
  const freeFrom = toCents(freeRaw);
  if (!name || name.length > 60) back(PATH, { error: "Pon un nombre de hasta 60 caracteres" });
  if (price === null || price < 0 || price > MAX_CENTS) back(PATH, { error: "Revisa el precio del envío. Para que sea gratis, pon 0" });
  if (freeRaw && (freeFrom === null || freeFrom <= 0 || freeFrom > MAX_CENTS)) {
    back(PATH, { error: "Revisa el importe de «Gratis desde», o déjalo vacío" });
  }
  return { name, price_cents: price, free_from_cents: freeFrom };
}

function fail(error: { code?: string; message: string }): never {
  back(PATH, { error: error.code === "23505" ? "Ya hay un tipo de envío con ese nombre" : error.message });
}

function done(ok: string): never {
  revalidatePath("/", "layout");
  back(PATH, { ok });
}

export async function createShippingType(fd: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("shipping_types").insert(rateFields(fd));
  if (error) fail(error);
  done("Tipo de envío creado");
}

export async function updateShippingType(id: string, fd: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("shipping_types").update(rateFields(fd)).eq("id", id);
  if (error) fail(error);
  done("Tipo de envío guardado");
}

export async function makeDefaultShippingType(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("store_settings").update({ default_shipping_type_id: id }).eq("id", true);
  if (error) fail(error);
  done("Tipo de envío predeterminado cambiado");
}

/** Los productos que lo usaban pasan al predeterminado (on delete set null). */
export async function deleteShippingType(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("shipping_types").delete().eq("id", id);
  if (error?.code === "23503") back(PATH, { error: "Es el predeterminado: elige otro como predeterminado antes de borrarlo" });
  if (error) fail(error);
  done("Tipo de envío borrado");
}
