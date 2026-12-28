"use server";

import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { isRole, ROLE_LABELS } from "@/lib/roles";
import { authPasswordMessage, passwordError } from "@/lib/password";

export async function addMember(fd: FormData) {
  await requireAdmin();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const role = fd.get("role");
  if (!isRole(role)) back("/admin/equipo", { error: "Elige un rol" });
  // Buscar el usuario por email requiere la clave secreta (auth.users no es accesible con RLS).
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) back("/admin/equipo", { error: error.message });
  const user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) back("/admin/equipo", { error: "Esa persona tiene que crear antes su cuenta en /login" });

  const supabase = await createClient();
  const { error: e2 } = await supabase.from("user_roles").upsert({ user_id: user.id, role });
  if (e2) back("/admin/equipo", { error: e2.message });
  back("/admin/equipo", { ok: `${email} añadido como ${ROLE_LABELS[role].toLowerCase()}` });
}

/**
 * Crea una cuenta nueva (ya confirmada, sin correo de verificación) y le da acceso al backoffice.
 * La contraseña es provisional: quien la reciba puede cambiarla con "¿Olvidaste tu contraseña?".
 */
export async function createMember(fd: FormData) {
  await requireAdmin();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const role = fd.get("role");
  if (!isRole(role)) back("/admin/equipo", { error: "Elige un rol" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back("/admin/equipo", { error: "Escribe un email válido" });
  const weak = passwordError(password);
  if (weak) back("/admin/equipo", { error: weak });

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) {
    const msg = authPasswordMessage(error);
    back("/admin/equipo", {
      error: msg === "Ya existe una cuenta con ese email" ? `${msg}. Usa "Dar acceso a una cuenta existente".` : msg,
    });
  }

  const supabase = await createClient();
  const { error: e2 } = await supabase.from("user_roles").insert({ user_id: data.user.id, role });
  if (e2) {
    // Sin rol la cuenta no sirve para lo que se pidió: la borramos para poder reintentar.
    await admin.auth.admin.deleteUser(data.user.id);
    back("/admin/equipo", { error: e2.message });
  }
  back("/admin/equipo", {
    ok: `Cuenta ${email} creada como ${ROLE_LABELS[role].toLowerCase()}. Pásale la contraseña por un canal seguro.`,
  });
}

export async function removeMember(userId: string) {
  const me = await requireAdmin();
  if (userId === me.id) back("/admin/equipo", { error: "No puedes quitarte a ti mismo" });
  const supabase = await createClient();
  await supabase.from("user_roles").delete().eq("user_id", userId);
  back("/admin/equipo", { ok: "Acceso retirado" });
}
