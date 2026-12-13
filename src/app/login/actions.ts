"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { siteUrl } from "@/lib/site-url";
import { authPasswordMessage, passwordError } from "@/lib/password";

function safeNext(v: FormDataEntryValue | null) {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/cuenta";
}

export async function signIn(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
  });
  if (error) back(`/login?next=${encodeURIComponent(next)}`, { error: "Email o contraseña incorrectos" });
  redirect(next);
}

export async function signUp(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const weak = passwordError(password);
  if (weak) back(`/login?next=${encodeURIComponent(next)}`, { error: weak });
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) back(`/login?next=${encodeURIComponent(next)}`, { error: authPasswordMessage(error) });
  if (!data.session) {
    back("/login", { ok: "Te hemos enviado un email para confirmar la cuenta." });
  }
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/** Envía el correo de recuperación. El enlace caduca según "Email OTP Expiration" en Supabase (1 h). */
export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) back("/recuperar", { error: "Escribe tu email" });
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=/nueva-contrasena`,
  });
  // Solo mostramos el error si es de límite de envíos; nunca revelamos si el email existe.
  if (error && error.status === 429) {
    back("/recuperar", { error: "Has pedido demasiados correos. Espera unos minutos y vuelve a intentarlo." });
  }
  back("/recuperar", {
    ok: "Si hay una cuenta con ese email, te hemos enviado un enlace para cambiar la contraseña. Caduca en 1 hora.",
  });
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const weak = passwordError(password);
  if (weak) back("/nueva-contrasena", { error: weak });
  if (password !== confirm) back("/nueva-contrasena", { error: "Las contraseñas no coinciden" });
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) back("/recuperar", { error: "El enlace no es válido o ha caducado. Pide uno nuevo." });
  const { error } = await supabase.auth.updateUser({ password });
  if (error) back("/nueva-contrasena", { error: authPasswordMessage(error) });
  back("/cuenta", { ok: "Contraseña cambiada" });
}
