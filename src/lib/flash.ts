import "server-only";
import { redirect } from "next/navigation";
import { safePath } from "@/lib/safe-path";

/** Redirige mostrando un mensaje (?ok= o ?error=) que pinta <Flash/>. */
export function back(rawPath: string, msg: { ok?: string; error?: string }): never {
  // Algunas acciones reciben la ruta de vuelta desde el formulario: nunca salimos de la web.
  const path = safePath(rawPath, "/");
  const params = new URLSearchParams();
  if (msg.ok) params.set("ok", msg.ok);
  if (msg.error) params.set("error", msg.error);
  redirect(`${path}${path.includes("?") ? "&" : "?"}${params}`);
}
