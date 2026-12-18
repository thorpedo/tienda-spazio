import Link from "next/link";
import { LoginForm } from "./login-form";
import { Flash, type SP } from "@/components/flash";
import { getStoreSettings } from "@/lib/settings";
import { Logo } from "@/components/logo";
import { safePath } from "@/lib/safe-path";
import { NO_INDEX } from "@/lib/seo";

export const metadata = { title: "Acceder", robots: NO_INDEX };

export default async function LoginPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const settings = await getStoreSettings();
  const next = safePath(sp.next, "/cuenta");
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-6 py-20">
      <Link href="/" className="mb-12 flex justify-center text-sm">
        <Logo settings={settings} className="h-10" />
      </Link>
      <Flash ok={sp.ok} error={sp.error} />
      <LoginForm next={next} />
    </main>
  );
}
