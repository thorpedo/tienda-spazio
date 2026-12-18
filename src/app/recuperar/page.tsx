import Link from "next/link";
import { requestPasswordReset } from "../login/actions";
import { Flash, type SP } from "@/components/flash";
import { getStoreSettings } from "@/lib/settings";
import { Logo } from "@/components/logo";
import { Captcha } from "@/components/captcha";
import { NO_INDEX } from "@/lib/seo";

export const metadata = { title: "Recuperar contraseña", robots: NO_INDEX };

export default async function RecoverPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const settings = await getStoreSettings();
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-6 py-20">
      <Link href="/" className="mb-12 flex justify-center text-sm">
        <Logo settings={settings} className="h-10" />
      </Link>
      <h1 className="h1 mb-2">Recuperar contraseña</h1>
      <p className="mb-6 text-sm text-stone-500">
        Te enviaremos un enlace para elegir una contraseña nueva. El enlace caduca en 1 hora.
      </p>
      <Flash ok={sp.ok} error={sp.error} />
      <form action={requestPasswordReset} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <Captcha />
        <button className="btn w-full">Enviar enlace</button>
      </form>
      <p className="mt-6 text-center text-xs">
        <Link href="/login" className="text-stone-500 underline hover:text-ink">Volver a entrar</Link>
      </p>
    </main>
  );
}
