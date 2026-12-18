import Link from "next/link";
import { redirect } from "next/navigation";
import { updatePassword } from "../login/actions";
import { Flash, type SP } from "@/components/flash";
import { PasswordInput } from "@/components/password-input";
import { NewPasswordInput } from "@/components/password-rules";
import { getStoreSettings } from "@/lib/settings";
import { getUser } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { NO_INDEX } from "@/lib/seo";

export const metadata = { title: "Nueva contraseña", robots: NO_INDEX };

export default async function NewPasswordPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/recuperar?error=" + encodeURIComponent("El enlace no es válido o ha caducado. Pide uno nuevo."));
  const settings = await getStoreSettings();
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-6 py-20">
      <Link href="/" className="mb-12 flex justify-center text-sm">
        <Logo settings={settings} className="h-10" />
      </Link>
      <h1 className="h1 mb-2">Nueva contraseña</h1>
      <p className="mb-6 text-sm text-stone-500">Para {user.email}.</p>
      <Flash ok={sp.ok} error={sp.error} />
      <form action={updatePassword} className="space-y-4">
        <div>
          <label className="label" htmlFor="password">Contraseña nueva</label>
          <NewPasswordInput id="password" name="password" required autoComplete="new-password" />
        </div>
        <div>
          <label className="label" htmlFor="confirm">Repite la contraseña</label>
          <PasswordInput id="confirm" name="confirm" required minLength={8} autoComplete="new-password" />
        </div>
        <button className="btn w-full">Guardar contraseña</button>
      </form>
    </main>
  );
}
