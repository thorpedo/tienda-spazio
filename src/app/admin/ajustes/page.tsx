import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { Flash, type SP } from "@/components/flash";
import { removeLogo, saveFiscalData, saveStoreName, uploadLogo } from "./actions";

export const metadata = { title: "Ajustes de la tienda" };

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireAdmin();
  const settings = await getStoreSettings();
  const fiscalOk = Boolean(settings.legalName && settings.taxId);

  return (
    <div className="max-w-3xl">
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="h1 mb-6">Ajustes de la tienda</h1>

      <Link href="/admin/ajustes/pagos" className="card mb-6 flex items-center justify-between hover:bg-mist">
        <span>
          <span className="h2 mb-1 block">Pagos</span>
          <span className="text-sm text-stone-500">
            {settings.payments.tpvEnabled
              ? `Tarjeta${settings.payments.bizumEnabled ? " y Bizum" : ""} por TPV (${settings.payments.tpvTestMode ? "modo pruebas" : "modo real"})${settings.payments.manualEnabled ? " + transferencia" : ""}`
              : "Solo transferencia (pago manual)"}
          </span>
        </span>
        <span aria-hidden>→</span>
      </Link>

      <Link href="/admin/ajustes/envios" className="card mb-6 flex items-center justify-between hover:bg-mist">
        <span>
          <span className="h2 mb-1 block">Envíos</span>
          <span className="text-sm text-stone-500">Tipos de envío, precios y envío gratis</span>
        </span>
        <span aria-hidden>→</span>
      </Link>

      <section className="card mb-6">
        <h2 className="h2">Logo</h2>
        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <span className="label">Sobre fondo claro (tienda)</span>
            <div className="flex h-28 items-center justify-center border border-line bg-white px-6">
              {settings.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={settings.logoUrl} alt="Logo actual" className="max-h-16 w-auto object-contain" />
              ) : (
                <span className="text-sm uppercase tracking-[0.35em]">{settings.storeName}</span>
              )}
            </div>
          </div>
          <div>
            <span className="label">Tamaño en la cabecera</span>
            <div className="flex h-28 items-center border border-line bg-white px-6">
              {settings.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={settings.logoUrl} alt="" className="h-8 w-auto object-contain" />
              ) : (
                <span className="text-sm text-stone-400">Sin logo: se muestra el nombre</span>
              )}
            </div>
          </div>
        </div>
        <form action={uploadLogo} className="flex flex-wrap items-center gap-3">
          <input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" required className="text-sm" />
          <button className="btn">{settings.logoUrl ? "Cambiar logo" : "Subir logo"}</button>
        </form>
        <p className="mt-2 text-xs text-stone-500">PNG con fondo transparente o SVG, máximo 2 MB. Se recomienda un logo horizontal.</p>
        {settings.logoUrl && (
          <form action={removeLogo} className="mt-4 border-t border-line pt-4">
            <button className="btn-danger">Quitar logo</button>
          </form>
        )}
      </section>

      <form action={saveStoreName} className="card flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <span className="label">Nombre de la tienda</span>
          <input className="input" name="store_name" defaultValue={settings.storeName} required />
        </div>
        <button className="btn-ghost">Guardar</button>
      </form>
      <p className="mt-2 text-xs text-stone-500">El nombre se usa cuando no hay logo y como texto alternativo del logo.</p>

      <form action={saveFiscalData} className="card mt-6 space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="h2 mb-0">Datos fiscales</h2>
          <span className={`text-xs ${fiscalOk ? "text-emerald-700" : "text-amber-700"}`}>
            {fiscalOk ? "Los recibos se emiten como factura simplificada" : "Sin NIF y razón social se emite un recibo, no una factura"}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <span className="label">Razón social</span>
            <input className="input" name="legal_name" defaultValue={settings.legalName ?? ""} placeholder="Spazio en Blanco S.L. o nombre y apellidos" />
          </div>
          <div>
            <span className="label">NIF / CIF</span>
            <input className="input uppercase" name="tax_id" defaultValue={settings.taxId ?? ""} placeholder="B12345678" />
          </div>
          <div className="md:col-span-2">
            <span className="label">Dirección fiscal</span>
            <textarea className="input" name="fiscal_address" rows={2} defaultValue={settings.fiscalAddress ?? ""} placeholder="Calle, número, código postal y ciudad" />
          </div>
          <div>
            <span className="label">Tipo de titular</span>
            <select className="input" name="holder_type" defaultValue={settings.holderType}>
              <option value="sociedad">Sociedad (S.L., S.A.…)</option>
              <option value="autonomo">Autónomo</option>
            </select>
          </div>
          <div>
            <span className="label">Ciudad de los juzgados</span>
            <input className="input" name="jurisdiction_city" defaultValue={settings.jurisdictionCity ?? ""} placeholder="Madrid" />
          </div>
          <div className="md:col-span-2">
            <span className="label">Datos del Registro Mercantil (solo sociedades)</span>
            <input className="input" name="registry_info" defaultValue={settings.registryInfo ?? ""} placeholder="Registro Mercantil de Madrid, tomo 1234, folio 56, hoja M-78901" />
          </div>
          <div>
            <span className="label">Email de contacto</span>
            <input className="input" type="email" name="contact_email" defaultValue={settings.contactEmail ?? ""} placeholder="hola@spazioenblanco.com" />
          </div>
          <div>
            <span className="label">Teléfono (opcional)</span>
            <input className="input" type="tel" name="contact_phone" defaultValue={settings.contactPhone ?? ""} />
          </div>
          <p className="text-xs text-stone-500 md:col-span-2">
            Titular, NIF, dirección, contacto, registro y juzgados aparecen en el <a href="/aviso-legal" className="underline" target="_blank">aviso legal</a>.
          </p>
          <div>
            <span className="label">Serie de facturas</span>
            <input className="input uppercase" name="invoice_series" defaultValue={settings.invoiceSeries} maxLength={6} />
            <p className="mt-1 text-xs text-stone-500">Numeración: {settings.invoiceSeries}-{new Date().getFullYear()}-00001, 00002…</p>
          </div>
        </div>
        <button className="btn">Guardar datos fiscales</button>
        <p className="text-xs text-stone-500">
          Cada pedido recibe su número de factura, correlativo, en el momento en que se marca como pagado.
        </p>
      </form>
    </div>
  );
}
