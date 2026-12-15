import { requireStaff } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { fecha, label, optionsLabel } from "@/lib/format";
import { addMovement } from "./actions";

export const metadata = { title: "Stock" };

export default async function StockPage({ searchParams }: { searchParams: SP }) {
  await requireStaff(); // defensa en profundidad: además del layout y de RLS
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const bajo = sp.bajo === "1";
  const returnTo = `/admin/stock?${new URLSearchParams({ ...(q && { q }), ...(bajo && { bajo: "1" }) })}`;
  const supabase = await createClient();

  let inv = supabase.from("inventory_overview").select("*").order("product_name").order("sku");
  // Quitamos los caracteres con significado en los filtros de PostgREST (, ( ) * %)
  const term = q.replace(/[,()*%\\]/g, " ").trim();
  if (term) inv = inv.or(`product_name.ilike.%${term}%,sku.ilike.%${term}%`);
  if (bajo) inv = inv.eq("low_stock", true);

  const [{ data: rows }, { data: moves }] = await Promise.all([
    inv,
    supabase
      .from("stock_movements")
      .select("id, type, quantity, note, created_at, order_id, return_id, product_variants(sku, products(name))")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  return (
    <div>
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-2">Stock</h1>
      <p className="mb-6 text-sm text-stone-500">
        Las ventas, cancelaciones y devoluciones mueven el stock solas. Aquí registras entradas de proveedor, ajustes de
        inventario y bajas.
      </p>

      <form className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" name="q" defaultValue={q} placeholder="Producto o SKU" />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="bajo" value="1" defaultChecked={bajo} /> Solo poco stock</label>
        <button className="btn-ghost">Filtrar</button>
      </form>

      <div className="card mb-10 p-0">
        <table className="table">
          <thead>
            <tr><th>Producto</th><th>SKU</th><th>Stock</th><th>Registrar movimiento</th></tr>
          </thead>
          <tbody>
            {(rows ?? []).map((r) => (
              <tr key={r.variant_id}>
                <td>
                  <Link className="underline" href={`/admin/productos/${r.product_id}`}>{r.product_name}</Link>
                  <div className="text-xs text-stone-500">{optionsLabel(r.options)}</div>
                </td>
                <td className="font-mono text-xs">{r.sku}</td>
                <td className={r.low_stock ? "font-medium text-red-700" : ""}>{r.stock_on_hand}</td>
                <td>
                  <form action={addMovement.bind(null, r.variant_id, returnTo)} className="flex gap-1">
                    <select name="type" className="input w-40" defaultValue="purchase">
                      <option value="purchase">Entrada proveedor (+)</option>
                      <option value="adjustment">Ajuste (±)</option>
                      <option value="damaged">Baja / merma (−)</option>
                    </select>
                    <input name="quantity" type="number" className="input w-20" placeholder="Uds." required />
                    <input name="note" className="input w-40" placeholder="Nota" />
                    <button className="btn-ghost">OK</button>
                  </form>
                </td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={4} className="text-stone-500">Sin resultados.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 className="h2">Últimos movimientos</h2>
      <div className="card p-0">
        <table className="table">
          <thead>
            <tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th>Cantidad</th><th>Origen / nota</th></tr>
          </thead>
          <tbody>
            {(moves ?? []).map((m) => {
              const v = m.product_variants as unknown as { sku: string; products: { name: string } } | null;
              return (
                <tr key={m.id}>
                  <td>{fecha(m.created_at)}</td>
                  <td>{v?.products?.name} <span className="font-mono text-xs text-stone-500">{v?.sku}</span></td>
                  <td>{label("stock_movement_type", m.type)}</td>
                  <td className={m.quantity > 0 ? "text-emerald-700" : "text-red-700"}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                  <td className="text-xs">
                    {m.order_id && <Link className="underline" href={`/admin/pedidos/${m.order_id}`}>Pedido</Link>}{" "}
                    {m.return_id && <Link className="underline" href={`/admin/devoluciones/${m.return_id}`}>Devolución</Link>}{" "}
                    {m.note}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
