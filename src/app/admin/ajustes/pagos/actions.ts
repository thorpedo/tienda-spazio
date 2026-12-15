"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { tpvConfig } from "@/lib/redsys";

const PATH = "/admin/ajustes/pagos";

export async function savePaymentSettings(fd: FormData) {
  await requireAdmin();
  const tpvEnabled = fd.get("tpv_enabled") === "on";
  const testMode = fd.get("tpv_mode") !== "live";
  const bizum = fd.get("tpv_bizum_enabled") === "on";
  const manual = fd.get("manual_payment_enabled") === "on";
  const instructions = String(fd.get("manual_payment_instructions") ?? "").trim().slice(0, 1000) || null;

  if (!tpvEnabled && !manual) back(PATH, { error: "Deja activada al menos una forma de pago" });
  if (tpvEnabled && !testMode && !tpvConfig(false)) {
    back(PATH, { error: "Para cobrar de verdad faltan las credenciales reales del TPV en Vercel (GETNET_MERCHANT_CODE, GETNET_TERMINAL y GETNET_SECRET_KEY)" });
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("store_settings")
    .update({
      tpv_enabled: tpvEnabled,
      tpv_test_mode: testMode,
      tpv_bizum_enabled: bizum,
      manual_payment_enabled: manual,
      manual_payment_instructions: instructions,
    })
    .eq("id", true);
  if (error) {
    back(PATH, {
      error: error.message.includes("tpv_") ? "Falta aplicar la migración de pagos en Supabase (20261215000000_pagos_tpv.sql)" : error.message,
    });
  }
  revalidatePath("/", "layout");
  back(PATH, { ok: "Ajustes de pago guardados" });
}
