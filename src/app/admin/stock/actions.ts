"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";

export async function addMovement(variantId: string, returnTo: string, fd: FormData) {
  await requireStaff();
  const type = String(fd.get("type"));
  let quantity = Math.trunc(Number(fd.get("quantity")));
  if (!["purchase", "adjustment", "damaged"].includes(type) || !quantity) {
    back(returnTo, { error: "Indica un tipo y una cantidad distinta de 0" });
  }
  // Entradas siempre suman, bajas siempre restan; el ajuste respeta el signo.
  if (type === "purchase") quantity = Math.abs(quantity);
  if (type === "damaged") quantity = -Math.abs(quantity);

  const supabase = await createClient();
  const { error } = await supabase.from("stock_movements").insert({
    variant_id: variantId,
    type,
    quantity,
    note: String(fd.get("note") ?? "").trim() || null,
  });
  if (error) {
    const msg = error.message.includes("stock_non_negative") ? "El stock no puede quedar en negativo" : error.message;
    back(returnTo, { error: msg });
  }
  revalidatePath("/", "layout");
  back(returnTo, { ok: "Stock actualizado" });
}
