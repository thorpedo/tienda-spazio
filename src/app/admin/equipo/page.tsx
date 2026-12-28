import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { fecha } from "@/lib/format";
import { addMember, createMember, removeMember } from "./actions";
import { isRole, ROLE_LABELS } from "@/lib/roles";
import { NewPasswordInput } from "@/components/password-rules";

export const metadata = { title: "Equipo" };

export default async function TeamPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const supabase = await createClient();
  const { data: roles } = await supabase.from("user_roles").select("user_id, role, created_at").order("created_at");
  const { data: users } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  const emailOf = (id: string) => users?.users.find((u) => u.id === id)?.email ?? id;

  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6">Equipo</h1>
      <div className="card mb-6 p-0">
        <table className="table">
          <thead><tr><th>Email</th><th>Rol</th><th>Desde</th><th></th></tr></thead>
          <tbody>
            {(roles ?? []).map((r) => (
              <tr key={r.user_id}>
                <td>{emailOf(r.user_id)}</td>
                <td>{isRole(r.role) ? ROLE_LABELS[r.role] : r.role}</td>
                <td>{fecha(r.created_at, false)}</td>
                <td className="text-right">
                  {r.user_id !== me.id && (
                    <form action={removeMember.bind(null, r.user_id)}><button className="btn-danger text-xs">Quitar acceso</button></form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form action={createMember} className="card mb-6 space-y-4">
        <div>
          <h2 className="font-medium">Crear usuario nuevo</h2>
          <p className="text-xs text-stone-500">La cuenta queda confirmada y con acceso al backoffice. Comparte la contraseña por un canal seguro; luego puede cambiarla desde «¿Olvidaste tu contraseña?».</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="new-email">Email</label>
            <input className="input" id="new-email" name="email" type="email" required autoComplete="off" />
          </div>
          <div>
            <label className="label" htmlFor="new-role">Rol</label>
            <select className="input" id="new-role" name="role" defaultValue="admin"><RoleOptions /></select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="new-password">Contraseña provisional</label>
          <NewPasswordInput id="new-password" name="password" required autoComplete="new-password" />
        </div>
        <button className="btn">Crear usuario</button>
      </form>
      <form action={addMember} className="card flex flex-wrap items-end gap-2">
        <div className="w-full"><h2 className="font-medium">Dar acceso a una cuenta existente</h2></div>
        <div className="flex-1"><span className="label">Email (ya registrado en la tienda)</span><input className="input" name="email" type="email" required /></div>
        <div>
          <span className="label">Rol</span>
          <select className="input" name="role" defaultValue="staff"><RoleOptions /></select>
        </div>
        <button className="btn">Dar acceso</button>
      </form>
      <p className="mt-3 text-xs text-stone-500">Equipo: gestiona productos, stock, pedidos y postventa. Administrador: además gestiona el equipo y los ajustes. Editor: solo puede cambiar la portada y la agenda de la web.</p>
    </div>
  );
}

function RoleOptions() {
  return Object.entries(ROLE_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>);
}
