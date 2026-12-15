import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { Flash, type SP } from "@/components/flash";
import { tpvConfig } from "@/lib/redsys";
import { savePaymentSettings } from "./actions";

export const metadata = { title: "Pagos" };

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Madrid" }).format(new Date(iso));

export default async function PaymentSettingsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireAdmin();
  const { payments: p } = await getStoreSettings();
  const test = tpvConfig(true)!;
  const live = tpvConfig(false);

  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <Link href="/admin/ajustes" className="text-xs text-stone-500 underline">← Ajustes</Link>
      <h1 className="h1 mt-2 mb-6">Pagos</h1>

      <section className="card mb-6 text-sm">
        <h2 className="h2">Conexión con el TPV (Getnet by Santander)</h2>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
          <dt className="text-stone-500">Credenciales de pruebas</dt>
          <dd>
            {test.publicSandbox ? (
              <span className="text-amber-700">Comercio de pruebas público de Redsys (aún no has puesto las tuyas)</span>
            ) : (
              <span className="text-emerald-700">Las tuyas · comercio {test.merchantCode}, terminal {test.terminal}</span>
            )}
          </dd>
          <dt className="text-stone-500">Credenciales reales</dt>
          <dd>
            {live ? (
              <span className="text-emerald-700">Puestas · comercio {live.merchantCode}, terminal {live.terminal}</span>
            ) : (
              <span className="text-amber-700">Sin poner: no se puede cobrar de verdad todavía</span>
            )}
          </dd>
          <dt className="text-stone-500">Último aviso del banco</dt>
          <dd>{p.lastNotificationAt ? dateTime(p.lastNotificationAt) : "Ninguno todavía"}</dd>
        </dl>
        <p className="mt-4 text-xs text-stone-500">
          Las claves no se guardan aquí: se ponen en Vercel → Settings → Environment Variables (GETNET_MERCHANT_CODE,
          GETNET_TERMINAL, GETNET_SECRET_KEY y, para pruebas, las mismas con GETNET_TEST_ delante) y se vuelve a desplegar.
          En el portal del TPV, la notificación online debe apuntar a <code>/api/pagos/getnet</code> de la web.
        </p>
      </section>

      <form action={savePaymentSettings} className="card space-y-5 text-sm">
        <h2 className="h2">Formas de pago en la tienda</h2>

        <label className="flex items-start gap-2">
          <input type="checkbox" name="tpv_enabled" defaultChecked={p.tpvEnabled} className="mt-0.5" />
          <span>
            <span className="block font-medium">Tarjeta (TPV virtual)</span>
            <span className="text-xs text-stone-500">Visa, Mastercard y, si los tienes contratados, Apple Pay y Google Pay.</span>
          </span>
        </label>

        <fieldset className="ml-6 space-y-2">
          <legend className="label">Modo</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="tpv_mode" value="test" defaultChecked={p.tpvTestMode} /> Pruebas (no se cobra nada real)
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="tpv_mode" value="live" defaultChecked={!p.tpvTestMode} disabled={!live} /> Real
            {!live && <span className="text-xs text-stone-500">(necesita las credenciales reales)</span>}
          </label>
        </fieldset>

        <label className="ml-6 flex items-start gap-2">
          <input type="checkbox" name="tpv_bizum_enabled" defaultChecked={p.bizumEnabled} className="mt-0.5" />
          <span>
            <span className="block font-medium">Bizum</span>
            <span className="text-xs text-stone-500">Actívalo solo si Bizum está dado de alta en tu contrato del TPV.</span>
          </span>
        </label>

        <label className="flex items-start gap-2 border-t border-line pt-5">
          <input type="checkbox" name="manual_payment_enabled" defaultChecked={p.manualEnabled} className="mt-0.5" />
          <span>
            <span className="block font-medium">Transferencia bancaria (pago manual)</span>
            <span className="text-xs text-stone-500">El pedido queda pendiente y lo marcas como pagado a mano.</span>
          </span>
        </label>
        <div className="ml-6">
          <span className="label">Instrucciones que verá el cliente</span>
          <textarea
            className="input min-h-24"
            name="manual_payment_instructions"
            maxLength={1000}
            defaultValue={p.manualInstructions ?? ""}
            placeholder="Haz una transferencia a ES00 0000 0000 0000 0000 0000 indicando el número de pedido."
          />
        </div>

        <button className="btn">Guardar</button>
      </form>
    </div>
  );
}
