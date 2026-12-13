/**
 * Devuelve `value` solo si es una ruta interna de esta web (p.ej. "/cuenta?x=1").
 * Rechaza URLs absolutas, "//evil.com" y variantes con barra invertida ("/\evil.com"),
 * que los navegadores convierten en un dominio externo.
 */
export function safePath(value: unknown, fallback = "/"): string {
  const s = String(value ?? "");
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\") || /[\u0000-\u001f]/.test(s)) return fallback;
  try {
    const base = "http://interno.invalid";
    const u = new URL(s, base);
    if (u.origin !== base) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
