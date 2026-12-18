import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, type SP } from "@/components/flash";
import { Badge } from "@/components/badge";
import { euros, fecha } from "@/lib/format";
import { signOut } from "@/app/login/actions";
import { NO_INDEX } from "@/lib/seo";

export const metadata = { title: "Mi cuenta", robots: NO_INDEX };

export default async function Account({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: orders }, { data: incidents }] = await Promise.all([
    supabase.from("orders").select("id, number, status, total_cents, created_at").eq("customer_id", user.id).order("created_at", { ascending: false }),
    supabase.from("incidents").select("id, subject, status, updated_at").eq("customer_id", user.id).order("updated_at", { ascending: false }),
  ]);

  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mb-8 flex items-center justify-between">
        <h1 className="h1">Mi cuenta</h1>
        <form action={signOut}><button className="text-sm underline">Cerrar sesión</button></form>
      </div>
      <h2 className="h2">Pedidos</h2>
      <ul className="mb-10 divide-y divide-line border-y border-line text-sm">
        {(orders ?? []).map((o) => (
          <li key={o.id}>
            <Link href={`/cuenta/pedidos/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 hover:bg-mist">
              <span className="w-16 sm:w-20">#{o.number}</span>
              <span className="text-stone-500 sm:w-32">{fecha(o.created_at, false)}</span>
              <Badge group="order_status" value={o.status} />
              <span className="ml-auto">{euros(o.total_cents)}</span>
            </Link>
          </li>
        ))}
        {!orders?.length && <li className="py-3 text-stone-500">Aún no has hecho ningún pedido.</li>}
      </ul>
      {!!incidents?.length && (
        <>
          <h2 className="h2">Consultas e incidencias</h2>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {incidents.map((i) => (
              <li key={i.id}>
                <Link href={`/cuenta/incidencias/${i.id}`} className="flex items-center gap-4 py-3 hover:bg-mist">
                  <span className="flex-1">{i.subject}</span>
                  <Badge group="incident_status" value={i.status} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
