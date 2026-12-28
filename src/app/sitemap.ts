import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { LEGAL } from "@/lib/legal";

// Se regenera como mucho una vez por hora: los productos nuevos aparecen solos.
export const revalidate = 3600;

// Siempre el dominio principal, aunque la web también responda en tienda-spazio.vercel.app.
const BASE_URL = `https://${LEGAL.website}`;

/**
 * Índice para Google y otros buscadores: /sitemap.xml
 * Solo páginas públicas de la tienda (inicio, tienda, agenda, categorías, productos activos y textos legales).
 * Nada de /admin, /cuenta, /carrito ni /login.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Cliente anónimo sin cookies: solo ve lo que la RLS deja ver al público.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const [{ data: products }, { data: categories }] = await Promise.all([
    supabase.from("products").select("slug, updated_at").eq("status", "active").order("updated_at", { ascending: false }),
    supabase.from("categories").select("slug").order("position"),
  ]);

  const lastProductChange = products?.[0]?.updated_at ? new Date(products[0].updated_at) : new Date();

  return [
    { url: `${BASE_URL}/`, lastModified: lastProductChange, changeFrequency: "daily", priority: 1 },
    { url: `${BASE_URL}/tienda`, lastModified: lastProductChange, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/agenda`, changeFrequency: "weekly", priority: 0.7 },
    ...(categories ?? []).map((c) => ({
      url: `${BASE_URL}/tienda?categoria=${encodeURIComponent(c.slug)}`,
      lastModified: lastProductChange,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...(products ?? []).map((p) => ({
      url: `${BASE_URL}/producto/${encodeURIComponent(p.slug)}`,
      lastModified: new Date(p.updated_at),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    { url: `${BASE_URL}/terminos`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${BASE_URL}/aviso-legal`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
