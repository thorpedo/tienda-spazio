/**
 * Reglas de contraseña. Se usan igual en el navegador (aviso en vivo) y en el servidor (validación real).
 * Coinciden con la política "Password Requirements" de Supabase Auth
 * (minúsculas, mayúsculas, números y símbolos), así que solo se aceptan letras sin acentos ni ñ
 * para cumplir cada regla; una "ñ" o "Á" se puede usar, pero no cuenta como minúscula/mayúscula.
 */
export const PASSWORD_MIN = 8;

// Mismo conjunto de símbolos que acepta Supabase Auth.
const SYMBOLS = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";

export const PASSWORD_RULES = [
  { id: "length", label: `Al menos ${PASSWORD_MIN} caracteres`, test: (p: string) => p.length >= PASSWORD_MIN },
  { id: "lower", label: "Una minúscula (a-z)", test: (p: string) => /[a-z]/.test(p) },
  { id: "upper", label: "Una mayúscula (A-Z)", test: (p: string) => /[A-Z]/.test(p) },
  { id: "digit", label: "Un número (0-9)", test: (p: string) => /[0-9]/.test(p) },
  { id: "symbol", label: "Un signo (! ? . , - _ @ # …)", test: (p: string) => [...p].some((c) => SYMBOLS.includes(c)) },
] as const;

/** Devuelve el mensaje de error, o null si la contraseña cumple todas las reglas. */
export function passwordError(p: string): string | null {
  const missing = PASSWORD_RULES.filter((r) => !r.test(p)).map((r) => r.label[0].toLowerCase() + r.label.slice(1));
  if (!missing.length) return null;
  return `La contraseña necesita: ${missing.join(", ")}`;
}

/** Traduce los errores de contraseña que devuelve Supabase Auth. */
export function authPasswordMessage(error: { code?: string; message: string }): string {
  if (error.code === "weak_password") return `La contraseña no es lo bastante segura: usa al menos ${PASSWORD_MIN} caracteres con minúsculas, mayúsculas, números y signos`;
  if (error.code === "same_password") return "La nueva contraseña debe ser distinta de la anterior";
  if (error.code === "user_already_exists" || error.code === "email_exists") return "Ya existe una cuenta con ese email";
  return error.message;
}
