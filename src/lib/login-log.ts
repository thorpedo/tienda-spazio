import "server-only";
import { headers } from "next/headers";
import { clientIp } from "@/lib/client-ip";
import { createAdminClient } from "@/lib/supabase/admin";

export type LoginKind = "login" | "login_failed" | "login_blocked" | "logout" | "signup" | "password_reset_request" | "password_change";

/**
 * Guarda un acceso (con IP y navegador) en login_events. Lo ven solo los administradores
 * en Backoffice → Auditoría → Accesos; la base de datos borra lo que pasa de 180 días.
 * Nunca rompe el login: si falla, solo se avisa en el log del servidor.
 */
export async function logLogin(kind: LoginKind, email: string | null | undefined, userId?: string | null) {
  try {
    const h = await headers();
    const ip = await clientIp();
    const { error } = await createAdminClient().rpc("record_login_event", {
      p_kind: kind,
      p_email: (email ?? "").trim().toLowerCase().slice(0, 254) || null,
      p_user_id: userId ?? null,
      p_ip: ip,
      p_user_agent: (h.get("user-agent") ?? "").slice(0, 300),
    });
    if (error) console.error("login_events:", error.message);
  } catch (e) {
    console.error("login_events:", e);
  }
}

/** true si esta IP está bloqueada por demasiados intentos fallidos (10 en 15 min → 15 min de bloqueo). */
export async function loginBlocked() {
  try {
    const { data, error } = await createAdminClient().rpc("login_ip_blocked", { p_ip: await clientIp() });
    if (error) console.error("login_ip_blocked:", error.message);
    return data === true;
  } catch (e) {
    console.error("login_ip_blocked:", e);
    return false;  // si falla la comprobación no dejamos a nadie fuera
  }
}
