export const ROLE_LABELS = { admin: "Administrador", staff: "Equipo", editor: "Editor" } as const;

/** Roles del backoffice. Editor solo puede cambiar la portada y la agenda. */
export type Role = keyof typeof ROLE_LABELS;

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && Object.hasOwn(ROLE_LABELS, value);
}
