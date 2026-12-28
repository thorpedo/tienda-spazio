"use server";

import { revalidatePath } from "next/cache";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { madridToIso } from "@/lib/format";
import { blockFields, removePhoto, saveWithPhoto, text, uploadPhoto } from "@/lib/content-form";

const PATH = "/admin/agenda";

function eventFields(path: string, fd: FormData) {
  const block = blockFields(path, fd, 5000);
  if (!block.title) back(path, { error: "El título es obligatorio" });
  const starts_at = madridToIso(String(fd.get("starts_at") ?? ""));
  if (!starts_at) back(path, { error: "Pon la fecha y la hora de inicio" });
  const endRaw = String(fd.get("ends_at") ?? "");
  const ends_at = endRaw ? madridToIso(endRaw) : null;
  if (endRaw && !ends_at) back(path, { error: "Revisa la fecha de fin, o déjala vacía" });
  if (ends_at && ends_at < starts_at) back(path, { error: "La fecha de fin no puede ser anterior a la de inicio" });
  return { ...block, starts_at, ends_at, location: text(path, fd, "location", 200, "Lugar"), is_visible: fd.get("is_visible") === "on" };
}

function done(ok: string): never {
  revalidatePath("/agenda");
  back(PATH, { ok });
}

export async function createEvent(fd: FormData) {
  await requireEditor();
  const path = `${PATH}/nuevo`;
  const fields = eventFields(path, fd);
  const db = await createClient();
  const image_path = await uploadPhoto(path, db, fd);
  const { error } = await db.from("events").insert({ ...fields, image_path });
  if (error) {
    await removePhoto(db, image_path);
    back(path, { error: error.message });
  }
  done("Evento añadido");
}

export async function updateEvent(id: string, fd: FormData) {
  await requireEditor();
  const path = `${PATH}/${id}`;
  const fields = eventFields(path, fd);
  const db = await createClient();
  await saveWithPhoto(path, db, "events", id, fields, fd);
  done("Evento guardado");
}

export async function deleteEvent(id: string) {
  await requireEditor();
  const db = await createClient();
  const { data, error } = await db.from("events").delete().eq("id", id).select("image_path");
  if (error) back(`${PATH}/${id}`, { error: error.message });
  await removePhoto(db, data?.[0]?.image_path);
  done("Evento borrado");
}
