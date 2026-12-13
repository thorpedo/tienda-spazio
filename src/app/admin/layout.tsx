import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { signOut } from "@/app/login/actions";
import { getStoreSettings } from "@/lib/settings";

export const metadata = { title: "Backoffice" };

const nav = [
  ["/admin", "Resumen"],
  ["/admin/productos", "Productos"],
  ["/admin/stock", "Stock"],
  ["/admin/pedidos", "Pedidos"],
  ["/admin/devoluciones", "Devoluciones"],
  ["/admin/reembolsos", "Reembolsos"],
  ["/admin/incidencias", "Incidencias"],
  ["/admin/equipo", "Equipo"],
] as const;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const staff = await requireStaff();
  const settings = await getStoreSettings();
  const links = staff.role === "admin" ? [...nav, ["/admin/auditoria", "Auditoría"] as const, ["/admin/ajustes", "Ajustes"] as const] : nav;
  return (
    <div className="flex min-h-screen bg-mist">
      <aside className="w-56 shrink-0 border-r border-line bg-white p-5">
        <Link href="/admin" className="block text-sm tracking-[0.3em] uppercase">
          {settings.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.logoUrl} alt={settings.storeName} className="mb-1 h-7 w-auto object-contain" />
          ) : (
            settings.storeName
          )}
          <span className="block text-[10px] tracking-widest text-stone-400">backoffice</span>
        </Link>
        <nav className="mt-8 flex flex-col gap-1 text-sm">
          {links.map(([href, text]) => (
            <Link key={href} href={href} className="px-2 py-1.5 hover:bg-mist">
              {text}
            </Link>
          ))}
        </nav>
        <div className="mt-10 border-t border-line pt-4 text-xs text-stone-500">
          <p className="truncate">{staff.email}</p>
          <p className="mb-3">{staff.role === "admin" ? "Administrador" : "Equipo"}</p>
          <Link href="/" className="mb-2 block underline">
            Ver tienda
          </Link>
          <form action={signOut}>
            <button className="underline">Cerrar sesión</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-8">{children}</main>
    </div>
  );
}
