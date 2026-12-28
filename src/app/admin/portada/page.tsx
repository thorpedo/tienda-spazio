import Link from "next/link";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { loadHome } from "@/lib/content";
import { BlockFields } from "@/components/block-fields";
import { createSection, deleteSection, moveSection, saveHomePage, saveHomeProducts, updateSection } from "./actions";

export const metadata = { title: "Portada" };

export default async function HomeEditor({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireEditor();
  const { page, sections } = await loadHome(await createClient());

  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Portada</h1>
        <Link href="/" target="_blank" className="btn-ghost">Ver la portada</Link>
      </div>
      <p className="mb-6 text-sm text-stone-500">
        Es la primera página que ven los clientes. Guarda cada bloque por separado: los cambios se ven en la web al momento.
      </p>

      <form action={saveHomePage} className="card mb-8">
        <h2 className="h2">Cabecera</h2>
        <BlockFields block={page} titleRequired maxBody={1000} />
        <button className="btn mt-4">Guardar cabecera</button>
      </form>

      <h2 className="h2">Secciones</h2>
      {!sections.length && <p className="mb-4 text-sm text-stone-500">Todavía no hay secciones. Añade la primera aquí debajo.</p>}
      <div className="space-y-4">
        {sections.map((s, i) => (
          <section key={s.id} className="card">
            <form action={updateSection.bind(null, s.id)}>
              <BlockFields block={s} maxBody={5000} />
              <label className="mt-4 flex items-center gap-2 text-sm">
                <input type="checkbox" name="is_visible" defaultChecked={s.isVisible} /> Mostrar en la web
              </label>
              <button className="btn mt-4">Guardar sección</button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-4 text-xs text-stone-500">
              {i > 0 && <form action={moveSection.bind(null, s.id, -1)}><button className="underline">Subir</button></form>}
              {i < sections.length - 1 && <form action={moveSection.bind(null, s.id, 1)}><button className="underline">Bajar</button></form>}
              {!s.isVisible && <span className="text-amber-700">Oculta</span>}
              <form action={deleteSection.bind(null, s.id)} className="ml-auto">
                <button className="text-red-700 underline">Borrar sección</button>
              </form>
            </div>
          </section>
        ))}
      </div>

      <details className="card mt-4" open={!sections.length}>
        <summary className="cursor-pointer text-sm">Añadir una sección</summary>
        <form action={createSection} className="mt-4">
          <BlockFields maxBody={5000} />
          <button className="btn mt-4">Añadir sección</button>
        </form>
      </details>

      <form action={saveHomeProducts} className="card mt-8">
        <h2 className="h2">Productos</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="show_products" defaultChecked={page.showProducts} /> Mostrar los 4 productos más recientes al final de la portada
        </label>
        <label className="mt-4 block">
          <span className="label">Título</span>
          <input className="input" name="products_title" maxLength={120} defaultValue={page.productsTitle ?? ""} placeholder="Productos" />
        </label>
        <button className="btn mt-4">Guardar</button>
      </form>
    </div>
  );
}
