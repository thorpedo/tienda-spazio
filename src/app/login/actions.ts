"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { siteUrl } from "@/lib/site-url";
import { safePath } from "@/lib/safe-path";
import { logLogin, loginBlocked } from "@/lib/login-log";
import { captchaToken } from "@/lib/turnstile";
import { authPasswordMessage, passwordError } from "@/lib/password";

function safeNext(v: FormDataEntryValue | null) {
  return safePath(v, "/cuenta");
}

const CAPTCHA_MSG = "No hemos podido comprobar que no eres un robot. Recarga la página y vuelve a intentarlo.";

function isCaptchaError(error: { code?: string; message: string }) {
  return error.code === "captcha_failed" || /captcha/i.test(error.message);
}

export async function signIn(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "");
  if (await loginBlocked()) {
    back(`/login?next=${encodeURIComponent(next)}`, { error: "Demasiados intentos fallidos desde tu conexión. Espera 15 minutos y vuelve a probar." });
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: String(formData.get("password")),
    options: { captchaToken: captchaToken(formData) },
  });
  await logLogin(error ? "login_failed" : "login", email, data.user?.id);
  if (error) {
    const msg = isCaptchaError(error) ? CAPTCHA_MSG : "Email o contraseña incorrectos";
    back(`/login?next=${encodeURIComponent(next)}`, { error: msg });
  }
  redirect(next);
}

export async function signUp(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const weak = passwordError(password);
  if (weak) back(`/login?next=${encodeURIComponent(next)}`, { error: weak });
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { captchaToken: captchaToken(formData) } });
  if (error) back(`/login?next=${encodeURIComponent(next)}`, { error: isCaptchaError(error) ? CAPTCHA_MSG : authPasswordMessage(error) });
  await logLogin("signup", email, data.user?.id);
  if (!data.session) {
    back("/login", { ok: "Te hemos enviado un email para confirmar la cuenta." });
  }
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) await logLogin("logout", data.user.email, data.user.id);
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
    captchaToken: captchaToken(formData),
  });
  if (error && isCaptchaError(error)) back("/recuperar", { error: CAPTCHA_MSG });
  await logLogin("password_reset_request", email);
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
  await logLogin("password_change", data.user.email, data.user.id);
  back("/cuenta", { ok: "Contraseña cambiada" });
}
