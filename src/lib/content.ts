import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Bucket público con las fotos de la portada y la agenda. */
export const CONTENT_BUCKET = "content-images";

export function contentImageUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${CONTENT_BUCKET}/${path}`;
}

export type ContentBlock = {
  title: string | null;
  body: string | null;
  imagePath: string | null;
  imageAlt: string | null;
  buttonText: string | null;
  buttonHref: string | null;
};
export type HomePage = ContentBlock & { showProducts: boolean; productsTitle: string | null };
export type HomeSection = ContentBlock & { id: string; isVisible: boolean };

function blockFrom(row: Record<string, unknown>): ContentBlock {
  return {
    title: row.title as string | null,
    body: row.body as string | null,
    imagePath: row.image_path as string | null,
    imageAlt: row.image_alt as string | null,
    buttonText: row.button_text as string | null,
    buttonHref: row.button_href as string | null,
  };
}

/** Contenido de la portada. Las secciones ocultas solo las devuelve la base de datos al equipo. */
export async function loadHome(db: SupabaseClient): Promise<{ page: HomePage; sections: HomeSection[] }> {
  const [page, sections] = await Promise.all([
    db.from("home_page").select("*").single(),
    db.from("home_sections").select("*").order("position").order("created_at"),
  ]);
  const error = page.error ?? sections.error;
  if (error) throw new Error(`No se pudo leer la página de inicio: ${error.message}`);
  return {
    page: { ...blockFrom(page.data), showProducts: page.data.show_products, productsTitle: page.data.products_title },
    sections: (sections.data ?? []).map((s) => ({ ...blockFrom(s), id: s.id, isVisible: s.is_visible })),
  };
}

export type StoreEvent = ContentBlock & {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  isVisible: boolean;
};

export function eventFrom(row: Record<string, unknown>): StoreEvent {
  return {
    ...blockFrom(row),
    id: row.id as string,
    title: row.title as string,
    startsAt: row.starts_at as string,
    endsAt: row.ends_at as string | null,
    location: row.location as string | null,
    isVisible: row.is_visible as boolean,
  };
}

/** Enlaces permitidos en los botones: páginas de la tienda (/tienda), https, correo y teléfono. */
export function validHref(href: string) {
  if (/[\s\\\u0000-\u001f]/.test(href)) return false;
  return /^\/(?!\/)/.test(href) || /^https:\/\/[^/]/i.test(href) || /^mailto:[^@]+@[^@]+$/i.test(href) || /^tel:\+?[\d-]+$/i.test(href);
}
