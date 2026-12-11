import Link from "next/link";
import { signIn, signUp } from "./actions";
import { Flash, type SP } from "@/components/flash";
import { getStoreSettings } from "@/lib/settings";
import { Logo } from "@/components/logo";
import { PasswordInput } from "@/components/password-input";

export const metadata = { title: "Acceder" };

export default async function LoginPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const settings = await getStoreSettings();
  const next = typeof sp.next === "string" ? sp.next : "/cuenta";
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-6 py-20">
      <Link href="/" className="mb-12 flex justify-center text-sm">
        <Logo settings={settings} className="h-10" />
      </Link>
      <Flash ok={sp.ok} error={sp.error} />
      <form className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">Contraseña</label>
          <PasswordInput id="password" name="password" required minLength={8} autoComplete="current-password" />
          <p className="mt-2 text-right text-xs">
            <Link href="/recuperar" className="text-stone-500 underline hover:text-ink">¿Olvidaste tu contraseña?</Link>
          </p>
        </div>
        <div className="flex gap-3 pt-2">
          <button className="btn flex-1" formAction={signIn}>Entrar</button>
          <button className="btn-ghost flex-1" formAction={signUp}>Crear cuenta</button>
        </div>
      </form>
    </main>
  );
}
