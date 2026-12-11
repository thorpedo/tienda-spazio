import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { fecha } from "@/lib/format";
import { addMember, removeMember } from "./actions";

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
                <td>{r.role === "admin" ? "Administrador" : "Equipo"}</td>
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
      <form action={addMember} className="card flex flex-wrap items-end gap-2">
        <div className="flex-1"><span className="label">Email (ya registrado en la tienda)</span><input className="input" name="email" type="email" required /></div>
        <div>
          <span className="label">Rol</span>
          <select className="input" name="role" defaultValue="staff"><option value="staff">Equipo</option><option value="admin">Administrador</option></select>
        </div>
        <button className="btn">Dar acceso</button>
      </form>
      <p className="mt-3 text-xs text-stone-500">Equipo: gestiona productos, stock, pedidos y postventa. Administrador: además gestiona el equipo.</p>
    </div>
  );
}
