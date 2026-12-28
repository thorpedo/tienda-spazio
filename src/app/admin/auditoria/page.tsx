import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { fecha } from "@/lib/format";

export const metadata = { title: "Auditoría" };

const PAGE = 100;

const TABLES: Record<string, string> = {
  orders: "Pedidos",
  order_items: "Líneas de pedido",
  refunds: "Reembolsos",
  returns: "Devoluciones",
  return_items: "Líneas de devolución",
  return_internal_notes: "Notas de devolución",
  incidents: "Incidencias",
  incident_messages: "Mensajes de incidencia",
  products: "Productos",
  product_variants: "Variantes",
  product_images: "Imágenes",
  categories: "Categorías",
  stock_movements: "Movimientos de stock",
  user_roles: "Equipo",
  store_settings: "Ajustes",
  shipping_types: "Envíos",
  home_page: "Portada",
  home_sections: "Secciones de portada",
  events: "Agenda",
};

const ACTIONS: Record<string, string> = { INSERT: "Crea", UPDATE: "Cambia", DELETE: "Borra" };
const ROLES: Record<string, string> = { admin: "Administrador", staff: "Equipo", editor: "Editor", cliente: "Cliente", sistema: "Sistema" };

/** Enlace a la ficha del registro en el backoffice, si existe. */
function recordHref(table: string, id: string | null, changes: Record<string, unknown> | null) {
  if (!id) return null;
  const orderId = typeof changes?.order_id === "string" ? changes.order_id : null;
  switch (table) {
    case "orders": return `/admin/pedidos/${id}`;
    case "refunds": case "order_items": return orderId ? `/admin/pedidos/${orderId}` : null;
    case "returns": return `/admin/devoluciones/${id}`;
    case "incidents": return `/admin/incidencias/${id}`;
    case "products": return `/admin/productos/${id}`;
    case "events": return `/admin/agenda/${id}`;
    case "home_page": case "home_sections": return "/admin/portada";
    default: return null;
  }
}

function short(v: unknown): string {
  if (v === null || v === undefined) return "—";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 80 ? `${s.slice(0, 77)}…` : s;
}

function Changes({ action, changes }: { action: string; changes: Record<string, unknown> | null }) {
  if (!changes) return null;
  const entries = Object.entries(changes).filter(([k]) => !["id", "created_at", "updated_at"].includes(k));
  if (action === "UPDATE") {
    return (
      <ul className="space-y-0.5">
        {entries.map(([k, v]) => {
          const [before, after] = Array.isArray(v) ? v : [undefined, v];
          return (
            <li key={k}>
              <span className="text-stone-500">{k}:</span> <span className="line-through decoration-stone-400">{short(before)}</span> → {short(after)}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <details>
      <summary className="cursor-pointer text-stone-500">{entries.length} campos</summary>
      <ul className="mt-1 space-y-0.5">
        {entries.map(([k, v]) => (
          <li key={k}><span className="text-stone-500">{k}:</span> {short(v)}</li>
        ))}
      </ul>
    </details>
  );
}

const KINDS: Record<string, string> = {
  login: "Entra",
  login_failed: "Intento fallido",
  login_blocked: "IP bloqueada 15 min",
  logout: "Sale",
  signup: "Se registra",
  password_reset_request: "Pide cambiar contraseña",
  password_change: "Cambia contraseña",
};

function Tabs({ current }: { current: "cambios" | "accesos" }) {
  const cls = (on: boolean) => `px-3 py-1.5 text-sm ${on ? "border-b-2 border-ink font-medium" : "text-stone-500 hover:text-ink"}`;
  return (
    <nav className="mb-6 flex gap-2 border-b border-line">
      <Link href="/admin/auditoria" className={cls(current === "cambios")}>Cambios</Link>
      <Link href="/admin/auditoria?vista=accesos" className={cls(current === "accesos")}>Accesos</Link>
    </nav>
  );
}

async function Accesses({ sp }: { sp: Awaited<SP> }) {
  const email = typeof sp.email === "string" ? sp.email.replace(/[,()*%\\]/g, " ").trim().slice(0, 100) : "";
  const fallidos = sp.fallidos === "1";
  const page = Math.max(0, Number(typeof sp.p === "string" ? sp.p : 0) || 0);
  const supabase = await createClient();
  let query = supabase
    .from("login_events")
    .select("id, created_at, kind, email, ip, user_agent")
    .order("created_at", { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE - 1);
  if (email) query = query.ilike("email", `%${email}%`);
  if (fallidos) query = query.in("kind", ["login_failed", "login_blocked"]);
  const { data: rows, error } = await query;
  const qs = (p: number) => `/admin/auditoria?${new URLSearchParams({ vista: "accesos", ...(email && { email }), ...(fallidos && { fallidos: "1" }), p: String(p) })}`;

  return (
    <>
      <Flash error={error ? "No se pudo leer el registro de accesos. ¿Está aplicada la migración de seguridad?" : undefined} />
      <p className="mb-4 text-sm text-stone-500">Inicios y cierres de sesión, registros y cambios de contraseña, con IP. Se borran solos a los 180 días.</p>
      <form className="mb-4 flex flex-wrap items-center gap-2">
        <input type="hidden" name="vista" value="accesos" />
        <input className="input max-w-xs" name="email" defaultValue={email} placeholder="Email" />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="fallidos" value="1" defaultChecked={fallidos} /> Solo intentos fallidos</label>
        <button className="btn-ghost">Filtrar</button>
      </form>
      <div className="card p-0">
        <table className="table text-xs">
          <thead><tr><th>Fecha</th><th>Qué</th><th>Email</th><th>IP</th><th>Navegador</th></tr></thead>
          <tbody>
            {(rows ?? []).map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{fecha(r.created_at)}</td>
                <td className={["login_failed", "login_blocked"].includes(r.kind) ? "text-red-700" : ""}>{KINDS[r.kind] ?? r.kind}</td>
                <td>{r.email ?? "—"}</td>
                <td className="font-mono">{(r.ip as string | null) ?? "—"}</td>
                <td className="max-w-xs truncate text-stone-500" title={r.user_agent ?? ""}>{r.user_agent ?? "—"}</td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={5} className="text-stone-500">Sin registros.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-between text-sm">
        {page > 0 ? <Link className="underline" href={qs(page - 1)}>← Más recientes</Link> : <span />}
        {rows?.length === PAGE && <Link className="underline" href={qs(page + 1)}>Más antiguos →</Link>}
      </div>
    </>
  );
}

export default async function AuditPage({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  if (sp.vista === "accesos") {
    return (
      <div className="max-w-6xl">
        <h1 className="h1 mb-2">Auditoría</h1>
        <Tabs current="accesos" />
        <Accesses sp={sp} />
      </div>
    );
  }
  const tabla = typeof sp.tabla === "string" && sp.tabla in TABLES ? sp.tabla : "";
  const quien = typeof sp.quien === "string" ? sp.quien.replace(/[,()*%\\]/g, " ").trim().slice(0, 100) : "";
  const registro = typeof sp.registro === "string" && /^[0-9a-f-]{36}$/i.test(sp.registro) ? sp.registro : "";
  const page = Math.max(0, Number(typeof sp.p === "string" ? sp.p : 0) || 0);

  const supabase = await createClient();
  let query = supabase
    .from("audit_log")
    .select("id, created_at, actor_email, actor_role, action, table_name, record_id, changes")
    .order("created_at", { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE - 1);
  if (tabla) query = query.eq("table_name", tabla);
  if (quien) query = query.ilike("actor_email", `%${quien}%`);
  if (registro) query = query.eq("record_id", registro);
  const { data: rows, error } = await query;

  const qs = (p: number) => `/admin/auditoria?${new URLSearchParams({ ...(tabla && { tabla }), ...(quien && { quien }), ...(registro && { registro }), p: String(p) })}`;

  return (
    <div className="max-w-6xl">
      <Flash ok={sp.ok} error={sp.error ?? (error ? "No se pudo leer la auditoría. ¿Está aplicada la migración de seguridad?" : undefined)} />
      <h1 className="h1 mb-2">Auditoría</h1>
      <Tabs current="cambios" />
      <p className="mb-4 text-sm text-stone-500">Quién ha cambiado qué y cuándo. El registro no se puede editar ni borrar.</p>

      <form className="mb-4 flex flex-wrap gap-2">
        <select name="tabla" defaultValue={tabla} className="input max-w-xs">
          <option value="">Todo</option>
          {Object.entries(TABLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input className="input max-w-xs" name="quien" defaultValue={quien} placeholder="Email de quien lo hizo" />
        {registro && <input type="hidden" name="registro" value={registro} />}
        <button className="btn-ghost">Filtrar</button>
        {(tabla || quien || registro) && <Link href="/admin/auditoria" className="self-center text-sm underline">Quitar filtros</Link>}
      </form>

      <div className="card p-0">
        <table className="table text-xs">
          <thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Registro</th><th>Cambios</th></tr></thead>
          <tbody>
            {(rows ?? []).map((r) => {
              const changes = r.changes as Record<string, unknown> | null;
              const href = recordHref(r.table_name, r.record_id, changes);
              return (
                <tr key={r.id} className="align-top">
                  <td className="whitespace-nowrap">{fecha(r.created_at)}</td>
                  <td>{r.actor_email ?? "—"}<div className="text-stone-500">{ROLES[r.actor_role] ?? r.actor_role}</div></td>
                  <td className="whitespace-nowrap">{ACTIONS[r.action] ?? r.action} · {TABLES[r.table_name] ?? r.table_name}</td>
                  <td className="font-mono">
                    {href ? <Link className="underline" href={href}>{r.record_id?.slice(0, 8)}</Link> : r.record_id?.slice(0, 8) ?? "—"}
                    {r.record_id && <div><Link className="text-stone-500 underline" href={`/admin/auditoria?registro=${r.record_id}`}>historial</Link></div>}
                  </td>
                  <td className="max-w-md break-words"><Changes action={r.action} changes={changes} /></td>
                </tr>
              );
            })}
            {!rows?.length && <tr><td colSpan={5} className="text-stone-500">Sin registros.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-between text-sm">
        {page > 0 ? <Link className="underline" href={qs(page - 1)}>← Más recientes</Link> : <span />}
        {rows?.length === PAGE && <Link className="underline" href={qs(page + 1)}>Más antiguos →</Link>}
      </div>
    </div>
  );
}
