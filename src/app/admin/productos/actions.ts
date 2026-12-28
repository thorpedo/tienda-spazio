"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { parseOptions, slugify, toCents } from "@/lib/format";

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function productFields(fd: FormData) {
  const name = String(fd.get("name") ?? "").trim();
  return {
    name,
    slug: slugify(String(fd.get("slug") || name)),
    description: String(fd.get("description") ?? "").trim() || null,
    status: String(fd.get("status") || "draft"),
    category_id: String(fd.get("category_id") || "") || null,
    shipping_type_id: String(fd.get("shipping_type_id") || "") || null,
    base_price_cents: toCents(fd.get("price")) ?? 0,
    compare_at_cents: toCents(fd.get("compare_at")),
    tax_rate: Number(String(fd.get("tax_rate") || "21").replace(",", ".")),
    seo_title: String(fd.get("seo_title") ?? "").trim() || null,
    seo_description: String(fd.get("seo_description") ?? "").trim() || null,
  };
}

export async function createProduct(fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const fields = productFields(fd);
  if (!fields.name) back("/admin/productos/nuevo", { error: "El nombre es obligatorio" });

  const { data, error } = await supabase.from("products").insert(fields).select("id").single();
  if (error) back("/admin/productos/nuevo", { error: error.message });

  // Variante inicial (producto sin tallas/colores = una sola variante)
  const sku = String(fd.get("sku") || "").trim() || fields.slug.toUpperCase();
  const { data: v, error: vErr } = await supabase
    .from("product_variants")
    .insert({ product_id: data.id, sku, options: {} })
    .select("id")
    .single();
  if (vErr) back(`/admin/productos/${data.id}`, { error: `Producto creado, pero la variante falló: ${vErr.message}` });

  const initial = Number(fd.get("initial_stock") || 0);
  if (initial > 0) {
    await supabase.from("stock_movements").insert({ variant_id: v.id, type: "purchase", quantity: initial, note: "Stock inicial" });
  }

  revalidatePath("/admin/productos");
  redirect(`/admin/productos/${data.id}?ok=Producto+creado`);
}

export async function updateProduct(id: string, fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("products").update(productFields(fd)).eq("id", id);
  if (error) back(`/admin/productos/${id}`, { error: error.message });
  revalidatePath("/", "layout");
  back(`/admin/productos/${id}`, { ok: "Cambios guardados" });
}

export async function deleteProduct(id: string) {
  await requireStaff();
  const supabase = await createClient();
  // Si tiene pedidos, mejor archivar: las líneas de pedido guardan copia, pero
  // los movimientos de stock se perderían.
  const { count } = await supabase.from("order_items").select("id, product_variants!inner(product_id)", { count: "exact", head: true }).eq("product_variants.product_id", id);
  if (count) back(`/admin/productos/${id}`, { error: "Este producto tiene pedidos: archívalo en lugar de borrarlo" });
  const { data: imgs } = await supabase.from("product_images").select("storage_path").eq("product_id", id);
  if (imgs?.length) await supabase.storage.from("product-images").remove(imgs.map((i) => i.storage_path));
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) back(`/admin/productos/${id}`, { error: error.message });
  revalidatePath("/", "layout");
  redirect("/admin/productos?ok=Producto+eliminado");
}

export async function upsertVariant(productId: string, variantId: string | null, fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const fields = {
    sku: String(fd.get("sku") ?? "").trim(),
    options: parseOptions(String(fd.get("options") ?? "")),
    price_cents: toCents(fd.get("price")),
    low_stock_threshold: Number(fd.get("low_stock_threshold") || 2),
    is_active: fd.get("is_active") === "on",
  };
  if (!fields.sku) back(`/admin/productos/${productId}`, { error: "El SKU es obligatorio" });

  if (variantId) {
    const { error } = await supabase.from("product_variants").update(fields).eq("id", variantId);
    if (error) back(`/admin/productos/${productId}`, { error: error.message });
  } else {
    const { data, error } = await supabase
      .from("product_variants")
      .insert({ ...fields, product_id: productId })
      .select("id")
      .single();
    if (error) back(`/admin/productos/${productId}`, { error: error.message });
    const initial = Number(fd.get("initial_stock") || 0);
    if (initial > 0) {
      await supabase.from("stock_movements").insert({ variant_id: data.id, type: "purchase", quantity: initial, note: "Stock inicial" });
    }
  }
  revalidatePath(`/admin/productos/${productId}`);
  back(`/admin/productos/${productId}`, { ok: variantId ? "Variante actualizada" : "Variante añadida" });
}

export async function deleteVariant(productId: string, variantId: string) {
  await requireStaff();
  const supabase = await createClient();
  const { count } = await supabase.from("order_items").select("id", { count: "exact", head: true }).eq("variant_id", variantId);
  if (count) {
    await supabase.from("product_variants").update({ is_active: false }).eq("id", variantId);
    back(`/admin/productos/${productId}`, { ok: "La variante tiene pedidos: se ha desactivado en lugar de borrarla" });
  }
  const { error } = await supabase.from("product_variants").delete().eq("id", variantId);
  if (error) back(`/admin/productos/${productId}`, { error: error.message });
  back(`/admin/productos/${productId}`, { ok: "Variante eliminada" });
}

export async function uploadImages(productId: string, fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const files = fd.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) back(`/admin/productos/${productId}`, { error: "Elige al menos una imagen" });

  const { count } = await supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", productId);
  let position = count ?? 0;
  // Solo PNG, JPG y WEBP (nada de SVG, que puede llevar scripts); la extensión sale del tipo, no del nombre.
  for (const file of files) {
    if (!IMAGE_TYPES[file.type]) back(`/admin/productos/${productId}`, { error: `${file.name}: usa PNG, JPG o WEBP` });
    if (file.size > MAX_IMAGE_BYTES) back(`/admin/productos/${productId}`, { error: `${file.name} pasa de 5 MB` });
  }
  for (const file of files) {
    const ext = IMAGE_TYPES[file.type];
    const path = `${productId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type });
    if (error) back(`/admin/productos/${productId}`, { error: `Error subiendo ${file.name}: ${error.message}` });
    await supabase.from("product_images").insert({ product_id: productId, storage_path: path, alt: String(fd.get("alt") || "") || null, position: position++ });
  }
  revalidatePath("/", "layout");
  back(`/admin/productos/${productId}`, { ok: "Imágenes subidas" });
}

export async function deleteImage(productId: string, imageId: string) {
  await requireStaff();
  const supabase = await createClient();
  // La ruta se lee de la base de datos, no del formulario
  const { data: img } = await supabase.from("product_images").select("storage_path").eq("id", imageId).maybeSingle();
  if (img) await supabase.storage.from("product-images").remove([img.storage_path]);
  await supabase.from("product_images").delete().eq("id", imageId);
  revalidatePath("/", "layout");
  back(`/admin/productos/${productId}`, { ok: "Imagen eliminada" });
}

export async function makeCover(productId: string, imageId: string) {
  await requireStaff();
  const supabase = await createClient();
  const { data: imgs } = await supabase.from("product_images").select("id").eq("product_id", productId).order("position");
  const ordered = [imageId, ...(imgs ?? []).map((i) => i.id).filter((id) => id !== imageId)];
  await Promise.all(ordered.map((id, position) => supabase.from("product_images").update({ position }).eq("id", id)));
  revalidatePath("/", "layout");
  back(`/admin/productos/${productId}`, { ok: "Portada actualizada" });
}

export async function createCategory(fd: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) back("/admin/productos", { error: "Pon un nombre a la categoría" });
  const { error } = await supabase.from("categories").insert({ name, slug: slugify(name) });
  if (error) back("/admin/productos", { error: error.message });
  back("/admin/productos", { ok: "Categoría creada" });
}

export async function publishProduct(id: string) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("products").update({ status: "active" }).eq("id", id);
  if (error) back(`/admin/productos/${id}`, { error: error.message });
  revalidatePath("/", "layout");
  back(`/admin/productos/${id}`, { ok: "Producto publicado: ya se ve en la tienda" });
}
