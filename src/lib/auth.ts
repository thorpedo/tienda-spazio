import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isRole, type Role } from "@/lib/roles";

export type Staff = { id: string; email: string; role: Role };

/** Usuario autenticado (o null). Se memoriza por petición. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
});

export const getStaffRole = cache(async (): Promise<Staff["role"] | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
  return isRole(data?.role) ? data.role : null;
});

/** Para la portada, la agenda y el marco del backoffice: vale cualquier rol, también editor. */
export async function requireEditor(): Promise<Staff> {
  const user = await getUser();
  if (!user) redirect("/login?next=/admin");
  const role = await getStaffRole();
  if (!role) redirect("/?error=" + encodeURIComponent("No tienes acceso al backoffice"));
  return { id: user.id, email: user.email ?? "", role };
}

/** Para el resto del backoffice: exige rol staff o admin. Un editor acaba en la portada. */
export async function requireStaff(): Promise<Staff> {
  const staff = await requireEditor();
  if (staff.role === "editor") redirect("/admin/portada");
  return staff;
}

export async function requireAdmin(): Promise<Staff> {
  const staff = await requireStaff();
  if (staff.role !== "admin") redirect("/admin?error=" + encodeURIComponent("Solo los administradores pueden hacer esto"));
  return staff;
}

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login?next=/cuenta");
  return user;
}
