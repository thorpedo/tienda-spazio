import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { back } from "@/lib/flash";
import { CONTENT_BUCKET, validHref } from "@/lib/content";
import { MAX_PHOTO_BYTES } from "@/lib/photo-limits";

// Lo que comparten los formularios de Portada y Agenda. `path` es la pantalla a la que se vuelve si algo falla.

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export function text(path: string, fd: FormData, name: string, max: number, label: string) {
  // Los navegadores envían los saltos de línea como \r\n y maxLength los cuenta como uno.
  const v = String(fd.get(name) ?? "").replace(/\r\n/g, "\n").trim();
  if (v.length > max) back(path, { error: `${label}: máximo ${max} caracteres` });
  return v || null;
}

export function blockFields(path: string, fd: FormData, maxBody: number) {
  const button_text = text(path, fd, "button_text", 40, "Texto del botón");
  const button_href = text(path, fd, "button_href", 500, "Enlace del botón");
  if (Boolean(button_text) !== Boolean(button_href)) back(path, { error: "Para mostrar el botón rellena su texto y su enlace, o deja los dos vacíos" });
  if (button_href && !validHref(button_href)) {
    back(path, { error: "El enlace del botón debe empezar por / (una página de la web, como /tienda) o por https://" });
  }
  return {
    title: text(path, fd, "title", 120, "Título"),
    body: text(path, fd, "body", maxBody, "Texto"),
    image_alt: text(path, fd, "image_alt", 200, "Descripción de la foto"),
    button_text,
    button_href,
  };
}

/** Sube la foto elegida, si hay. Solo PNG, JPG y WEBP (nada de SVG, que puede llevar scripts). */
export async function uploadPhoto(path: string, db: SupabaseClient, fd: FormData): Promise<string | null> {
  const file = fd.get("image");
  if (!(file instanceof File) || file.size === 0) return null;
  const ext = IMAGE_TYPES[file.type];
  if (!ext) back(path, { error: "La foto tiene que ser PNG, JPG o WEBP" });
  if (file.size > MAX_PHOTO_BYTES) back(path, { error: "La foto no puede pasar de 4 MB" });
  const filePath = `${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from(CONTENT_BUCKET).upload(filePath, file, { contentType: file.type });
  if (error) back(path, { error: `No se pudo subir la foto: ${error.message}` });
  return filePath;
}

export async function removePhoto(db: SupabaseClient, filePath: string | null | undefined) {
  if (filePath) await db.storage.from(CONTENT_BUCKET).remove([filePath]);
}

/** Guarda una fila y cambia su foto: la antigua se borra solo cuando la nueva ya está guardada. */
export async function saveWithPhoto(
  path: string,
  db: SupabaseClient,
  table: "home_page" | "home_sections" | "events",
  id: string | boolean,
  fields: Record<string, unknown>,
  fd: FormData,
) {
  const { data: current } = await db.from(table).select("image_path").eq("id", id).maybeSingle();
  if (!current) back(path, { error: "Eso ya no existe: puede que lo haya borrado otra persona" });
  const uploaded = await uploadPhoto(path, db, fd);
  const image_path = uploaded ?? (fd.get("remove_image") === "on" ? null : current.image_path);
  const { data, error } = await db.from(table).update({ ...fields, image_path }).eq("id", id).select("id");
  if (error || !data?.length) {
    await removePhoto(db, uploaded);
    back(path, { error: error?.message ?? "No se pudo guardar" });
  }
  if (current.image_path !== image_path) await removePhoto(db, current.image_path);
}
