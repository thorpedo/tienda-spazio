import Link from "next/link";
import { CartCount, CartProvider } from "@/components/cart";
import { getStaffRole, getUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { Logo } from "@/components/logo";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [user, role, settings] = await Promise.all([getUser(), getStaffRole(), getStoreSettings()]);
  return (
    <CartProvider>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-4 text-sm sm:px-6 sm:py-5">
          <Link href="/" className="flex max-w-full items-center"><Logo settings={settings} /></Link>
          <nav className="flex shrink-0 items-center gap-4 sm:gap-6">
            <Link href="/tienda" className="hover:underline">Tienda</Link>
            <Link href="/agenda" className="hover:underline">Agenda</Link>
            {role && <Link href="/admin" className="hidden text-stone-500 hover:text-ink sm:inline">Backoffice</Link>}
            <Link href={user ? "/cuenta" : "/login"} className="hover:underline">{user ? "Mi cuenta" : "Entrar"}</Link>
            <Link href="/carrito" className="hover:underline"><CartCount /></Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      <footer className="border-t border-line py-8 text-center text-xs tracking-widest text-stone-400 uppercase">
        <p>{settings.storeName}</p>
        <nav className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-2">
          <Link href="/aviso-legal" className="hover:text-ink">Aviso legal</Link>
          <Link href="/terminos" className="hover:text-ink">Términos y condiciones</Link>
        </nav>
      </footer>
    </CartProvider>
  );
}
