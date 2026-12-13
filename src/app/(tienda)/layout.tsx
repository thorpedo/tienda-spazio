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
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 text-sm">
          <Link href="/" className="flex items-center"><Logo settings={settings} /></Link>
          <nav className="flex items-center gap-6">
            {role && <Link href="/admin" className="text-stone-500 hover:text-ink">Backoffice</Link>}
            <Link href={user ? "/cuenta" : "/login"} className="hover:underline">{user ? "Mi cuenta" : "Entrar"}</Link>
            <Link href="/carrito" className="hover:underline"><CartCount /></Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">{children}</main>
      <footer className="border-t border-line py-8 text-center text-xs tracking-widest text-stone-400 uppercase">
        <p>{settings.storeName}</p>
        <nav className="mt-3 flex justify-center gap-6">
          <Link href="/aviso-legal" className="hover:text-ink">Aviso legal</Link>
        </nav>
      </footer>
    </CartProvider>
  );
}
