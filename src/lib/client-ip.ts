import "server-only";
import { headers } from "next/headers";

/** IP del visitante. En Vercel, x-real-ip la pone la plataforma (el navegador no puede falsearla). */
export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "";
}
