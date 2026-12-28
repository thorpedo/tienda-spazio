"use server";

import { revalidatePath } from "next/cache";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { blockFields, removePhoto, saveWithPhoto, text, uploadPhoto } from "@/lib/content-form";

const PATH = "/admin/portada";

function done(ok: string): never {
  revalidatePath("/");
  back(PATH, { ok });
}

export async function saveHomePage(fd: FormData) {
  await requireEditor();
  const fields = blockFields(PATH, fd, 1000);
  if (!fields.title) back(PATH, { error: "El título de la cabecera es obligatorio" });
  const db = await createClient();
  await saveWithPhoto(PATH, db, "home_page", true, fields, fd);
  done("Cabecera guardada");
}

export async function saveHomeProducts(fd: FormData) {
  await requireEditor();
  const db = await createClient();
  const { error } = await db
    .from("home_page")
    .update({ show_products: fd.get("show_products") === "on", products_title: text(PATH, fd, "products_title", 120, "Título") })
    .eq("id", true);
  if (error) back(PATH, { error: error.message });
  done("Productos de la portada guardados");
}

export async function createSection(fd: FormData) {
  await requireEditor();
  const fields = blockFields(PATH, fd, 5000);
  const db = await createClient();
  const image_path = await uploadPhoto(PATH, db, fd);
  if (!fields.title && !fields.body && !image_path) back(PATH, { error: "La sección está vacía: pon un título, un texto o una foto" });
  const { data: last } = await db.from("home_sections").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await db.from("home_sections").insert({ ...fields, image_path, position: (last?.position ?? -1) + 1 });
  if (error) {
    await removePhoto(db, image_path);
    back(PATH, { error: error.message });
  }
  done("Sección añadida");
}

export async function updateSection(id: string, fd: FormData) {
  await requireEditor();
  const fields = { ...blockFields(PATH, fd, 5000), is_visible: fd.get("is_visible") === "on" };
  const db = await createClient();
  await saveWithPhoto(PATH, db, "home_sections", id, fields, fd);
  done("Sección guardada");
}

export async function moveSection(id: string, step: -1 | 1) {
  await requireEditor();
  const db = await createClient();
  const { data } = await db.from("home_sections").select("id, position").order("position").order("created_at");
  const list = data ?? [];
  const from = list.findIndex((s) => s.id === id);
  const to = from + (step === -1 ? -1 : 1);
  if (from < 0 || !list[to]) back(PATH, {});
  [list[from], list[to]] = [list[to], list[from]];
  const results = await Promise.all(
    list.flatMap((s, position) => (s.position === position ? [] : [db.from("home_sections").update({ position }).eq("id", s.id)])),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) back(PATH, { error: failed.error.message });
  done("Orden cambiado");
}

export async function deleteSection(id: string) {
  await requireEditor();
  const db = await createClient();
  const { data, error } = await db.from("home_sections").delete().eq("id", id).select("image_path");
  if (error) back(PATH, { error: error.message });
  await removePhoto(db, data?.[0]?.image_path);
  done("Sección borrada");
}
