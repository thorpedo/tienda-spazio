"use server";

import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";

export async function addMember(fd: FormData) {
  await requireAdmin();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const role = fd.get("role") === "admin" ? "admin" : "staff";
  // Buscar el usuario por email requiere la clave secreta (auth.users no es accesible con RLS).
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) back("/admin/equipo", { error: error.message });
  const user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) back("/admin/equipo", { error: "Esa persona tiene que crear antes su cuenta en /login" });

  const supabase = await createClient();
  const { error: e2 } = await supabase.from("user_roles").upsert({ user_id: user.id, role });
  if (e2) back("/admin/equipo", { error: e2.message });
  back("/admin/equipo", { ok: `${email} añadido como ${role === "admin" ? "administrador" : "equipo"}` });
}

export async function removeMember(userId: string) {
  const me = await requireAdmin();
  if (userId === me.id) back("/admin/equipo", { error: "No puedes quitarte a ti mismo" });
  const supabase = await createClient();
  await supabase.from("user_roles").delete().eq("user_id", userId);
  back("/admin/equipo", { ok: "Acceso retirado" });
}
