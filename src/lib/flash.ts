import "server-only";
import { redirect } from "next/navigation";

/** Redirige mostrando un mensaje (?ok= o ?error=) que pinta <Flash/>. */
export function back(path: string, msg: { ok?: string; error?: string }): never {
  const params = new URLSearchParams();
  if (msg.ok) params.set("ok", msg.ok);
  if (msg.error) params.set("error", msg.error);
  redirect(`${path}${path.includes("?") ? "&" : "?"}${params}`);
}
