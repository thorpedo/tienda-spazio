"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";

const PATH = "/admin/ajustes";
const ALLOWED = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
const MAX_BYTES = 2 * 1024 * 1024;

export async function uploadLogo(fd: FormData) {
  await requireAdmin();
  const file = fd.get("logo");
  if (!(file instanceof File) || file.size === 0) back(PATH, { error: "Elige un archivo" });
  if (!ALLOWED.includes(file.type)) back(PATH, { error: "Formato no válido: usa PNG, JPG, WEBP o SVG" });
  if (file.size > MAX_BYTES) back(PATH, { error: "El logo no puede pasar de 2 MB" });

  const supabase = await createClient();
  const { data: current } = await supabase.from("store_settings").select("logo_path").single();
  const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" } as Record<string, string>)[file.type];
  // Nombre nuevo en cada subida para que el navegador no muestre el logo antiguo en caché
  const path = `logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("branding").upload(path, file, { contentType: file.type });
  if (error) back(PATH, { error: `No se pudo subir: ${error.message}` });

  const { error: e2 } = await supabase.from("store_settings").update({ logo_path: path }).eq("id", true);
  if (e2) back(PATH, { error: e2.message });
  if (current?.logo_path) await supabase.storage.from("branding").remove([current.logo_path]);

  revalidatePath("/", "layout");
  back(PATH, { ok: "Logo actualizado" });
}

export async function removeLogo() {
  await requireAdmin();
  const supabase = await createClient();
  const { data: current } = await supabase.from("store_settings").select("logo_path").single();
  await supabase.from("store_settings").update({ logo_path: null }).eq("id", true);
  if (current?.logo_path) await supabase.storage.from("branding").remove([current.logo_path]);
  revalidatePath("/", "layout");
  back(PATH, { ok: "Logo eliminado: se mostrará el nombre de la tienda" });
}

export async function saveStoreName(fd: FormData) {
  await requireAdmin();
  const name = String(fd.get("store_name") ?? "").trim();
  if (!name) back(PATH, { error: "El nombre no puede estar vacío" });
  const supabase = await createClient();
  const { error } = await supabase.from("store_settings").update({ store_name: name }).eq("id", true);
  if (error) back(PATH, { error: error.message });
  revalidatePath("/", "layout");
  back(PATH, { ok: "Nombre guardado" });
}

/** Valida NIF, NIE o CIF españoles (formato y dígito de control). */
function validSpanishTaxId(raw: string) {
  const v = raw.toUpperCase().replace(/[\s-]/g, "");
  const letters = "TRWAGMYFPDXBNJZSQVHLCKE";
  if (/^\d{8}[A-Z]$/.test(v)) return letters[Number(v.slice(0, 8)) % 23] === v[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(v)) return letters[Number("XYZ".indexOf(v[0]) + v.slice(1, 8)) % 23] === v[8];
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(v)) {
    const d = v.slice(1, 8).split("").map(Number);
    let sum = 0;
    d.forEach((n, i) => { sum += i % 2 === 0 ? Math.floor((n * 2) / 10) + ((n * 2) % 10) : n; });
    const c = (10 - (sum % 10)) % 10;
    return v[8] === String(c) || v[8] === "JABCDEFGHI"[c];
  }
  return false;
}

export async function saveFiscalData(fd: FormData) {
  await requireAdmin();
  const legal_name = String(fd.get("legal_name") ?? "").trim() || null;
  const tax_id = String(fd.get("tax_id") ?? "").toUpperCase().replace(/[\s-]/g, "") || null;
  const fiscal_address = String(fd.get("fiscal_address") ?? "").trim() || null;
  const invoice_series = String(fd.get("invoice_series") ?? "").trim().toUpperCase() || "FS";
  const contact_email = String(fd.get("contact_email") ?? "").trim().toLowerCase() || null;
  const contact_phone = String(fd.get("contact_phone") ?? "").trim() || null;
  const holder_type = fd.get("holder_type") === "autonomo" ? "autonomo" : "sociedad";
  const registry_info = holder_type === "sociedad" ? String(fd.get("registry_info") ?? "").trim() || null : null;
  const jurisdiction_city = String(fd.get("jurisdiction_city") ?? "").trim() || null;
  if (tax_id && !validSpanishTaxId(tax_id)) back(PATH, { error: "El NIF no es válido. Revisa números y letra." });
  if (contact_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact_email)) back(PATH, { error: "El email de contacto no es válido" });
  if (!/^[A-Z0-9]{1,6}$/.test(invoice_series)) back(PATH, { error: "La serie solo puede tener letras y números (máx. 6)" });

  const supabase = await createClient();
  const { error } = await supabase
    .from("store_settings")
    .update({ legal_name, tax_id, fiscal_address, invoice_series, contact_email, contact_phone, holder_type, registry_info, jurisdiction_city })
    .eq("id", true);
  if (error) back(PATH, { error: error.message });
  revalidatePath("/", "layout");
  back(PATH, { ok: "Datos fiscales guardados" });
}
