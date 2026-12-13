/**
 * Clave PÚBLICA del widget de Cloudflare Turnstile (no es secreta: va en el HTML).
 * La clave secreta NO va aquí: se pega en Supabase → Authentication → Attack Protection.
 * Widget "Tienda Spazio - login" en Cloudflare (dominios spazioenblanco.com y tienda-spazio.vercel.app).
 */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "0x4AAAAAAGtXqR1aiguvoItS";

/** Token del CAPTCHA enviado con el formulario (o undefined si no hay CAPTCHA). */
export function captchaToken(fd: FormData) {
  return String(fd.get("cf-turnstile-response") ?? "") || undefined;
}
