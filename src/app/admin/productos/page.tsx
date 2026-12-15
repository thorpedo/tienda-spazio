import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { euros, imageUrl } from "@/lib/format";
import { createCategory } from "./actions";

export const metadata = { title: "Productos" };

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const estado = typeof sp.estado === "string" ? sp.estado : "";
  const supabase = await createClient();

  let query = supabase
    .from("products")
    .select("id, name, slug, status, base_price_cents, categories(name), product_images(storage_path, position), product_variants(stock_on_hand)")
    .order("created_at", { ascending: false });
  if (q) query = query.ilike("name", `%${q}%`);
  if (estado) query = query.eq("status", estado);
  const [{ data: products }, { data: categories }] = await Promise.all([
    query,
    supabase.from("categories").select("id, name").order("position"),
  ]);

  return (
    <div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Productos</h1>
        <Link href="/admin/productos/nuevo" className="btn">Nuevo producto</Link>
      </div>

      <form className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" name="q" defaultValue={q} placeholder="Buscar por nombre" />
        <select className="input max-w-44" name="estado" defaultValue={estado}>
          <option value="">Todos</option>
          <option value="active">Publicados</option>
          <option value="draft">Borradores</option>
          <option value="archived">Archivados</option>
        </select>
        <button className="btn-ghost">Filtrar</button>
      </form>

      <div className="card mb-10 p-0">
        <table className="table">
          <thead>
            <tr><th></th><th>Producto</th><th>Categoría</th><th>Estado</th><th>Precio</th><th>Stock</th></tr>
          </thead>
          <tbody>
            {(products ?? []).map((p) => {
              const cover = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
              const stock = (p.product_variants ?? []).reduce((s: number, v: { stock_on_hand: number }) => s + v.stock_on_hand, 0);
              const cat = p.categories as unknown as { name: string } | null;
              return (
                <tr key={p.id}>
                  <td className="w-14">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={imageUrl(cover.storage_path)} alt="" className="h-12 w-10 object-cover" />
                    ) : (
                      <div className="h-12 w-10 bg-mist" />
                    )}
                  </td>
                  <td>
                    <Link href={`/admin/productos/${p.id}`} className="underline">{p.name}</Link>
                    <div className="text-xs text-stone-400">/{p.slug}</div>
                  </td>
                  <td>{cat?.name ?? "—"}</td>
                  <td><Badge group="product_status" value={p.status} /></td>
                  <td>{euros(p.base_price_cents)}</td>
                  <td>{stock}</td>
                </tr>
              );
            })}
            {!products?.length && (
              <tr><td colSpan={6} className="text-stone-500">No hay productos.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="h2">Categorías</h2>
      <div className="card flex flex-wrap items-center gap-2">
        {(categories ?? []).map((c) => (
          <span key={c.id} className="border border-line px-2 py-1 text-sm">{c.name}</span>
        ))}
        <form action={createCategory} className="ml-auto flex gap-2">
          <input className="input" name="name" placeholder="Nueva categoría" />
          <button className="btn-ghost">Añadir</button>
        </form>
      </div>
    </div>
  );
}
