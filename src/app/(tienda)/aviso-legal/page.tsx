import { getStoreSettings } from "@/lib/settings";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Aviso legal", alternates: { canonical: "/aviso-legal" } };

/** Muestra el valor o, si falta, un marcador visible para rellenarlo. */
function Dato({ value, falta }: { value: string | null | undefined; falta: string }) {
  if (value && value.trim()) return <>{value}</>;
  return <span className="bg-amber-100 px-1 text-amber-800">[{falta}]</span>;
}

export default async function AvisoLegalPage() {
  const s = await getStoreSettings();
  const titular = <Dato value={s.legalName} falta="Razón social: rellénala en Ajustes → Datos fiscales" />;

  return (
    <article className="mx-auto max-w-3xl space-y-8 text-sm leading-relaxed text-stone-700">
      <header>
        <h1 className="h1 mb-2 text-ink">Aviso legal</h1>
        <p className="text-xs text-stone-400">Última actualización: {LEGAL.updatedAt}</p>
      </header>

      <section>
        <h2 className="h2">1. Datos identificativos</h2>
        <p className="mb-4">
          En cumplimiento del artículo 10 de la Ley 34/2002, de 11 de julio, de Servicios de la Sociedad de la
          Información y de Comercio Electrónico (LSSI-CE), se informa de los datos del titular de este sitio web:
        </p>
        <dl className="card grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[12rem_1fr]">
          <dt className="label mb-0">Titular</dt>
          <dd>{titular}</dd>
          <dt className="label mb-0">Nombre comercial</dt>
          <dd>{s.storeName}</dd>
          <dt className="label mb-0">NIF / CIF</dt>
          <dd><Dato value={s.taxId} falta="NIF: rellénalo en Ajustes → Datos fiscales" /></dd>
          <dt className="label mb-0">Domicilio</dt>
          <dd className="whitespace-pre-line"><Dato value={s.fiscalAddress} falta="Dirección: rellénala en Ajustes → Datos fiscales" /></dd>
          <dt className="label mb-0">Email</dt>
          <dd>
            {s.contactEmail ? <a href={`mailto:${s.contactEmail}`} className="underline">{s.contactEmail}</a> : <Dato value="" falta="Email: rellénalo en Ajustes → Datos fiscales" />}
          </dd>
          {s.contactPhone && (
            <>
              <dt className="label mb-0">Teléfono</dt>
              <dd>{s.contactPhone}</dd>
            </>
          )}
          {s.holderType === "sociedad" && (
            <>
              <dt className="label mb-0">Datos registrales</dt>
              <dd><Dato value={s.registryInfo} falta="Registro Mercantil: rellénalo en Ajustes → Datos fiscales" /></dd>
            </>
          )}
          <dt className="label mb-0">Sitio web</dt>
          <dd><a href={`https://${LEGAL.website}`} className="underline">{LEGAL.website}</a></dd>
        </dl>
      </section>

      <section>
        <h2 className="h2">2. Objeto y condiciones de uso</h2>
        <p className="mb-3">
          Este sitio web tiene por objeto la presentación y venta online de los productos de {s.storeName}. El acceso
          y uso del sitio atribuye la condición de usuario e implica la aceptación de este aviso legal.
        </p>
        <p>
          El usuario se compromete a hacer un uso adecuado de los contenidos y servicios, conforme a la ley, la buena
          fe y el orden público, y a no emplearlos para actividades ilícitas o que puedan dañar el sitio, a{" "}
          {titular} o a terceros. Es responsable de la veracidad de los datos que facilite y de mantener la
          confidencialidad de su contraseña.
        </p>
      </section>

      <section>
        <h2 className="h2">3. Propiedad intelectual e industrial</h2>
        <p>
          Todos los contenidos del sitio (textos, fotografías, diseños, logotipos, marcas y código) son propiedad de{" "}
          {titular} o de terceros que han autorizado su uso, y están protegidos por la normativa de propiedad
          intelectual e industrial. Queda prohibida su reproducción, distribución, comunicación pública o
          transformación sin autorización expresa, salvo para uso personal y privado.
        </p>
      </section>

      <section>
        <h2 className="h2">4. Responsabilidad</h2>
        <p className="mb-3">
          El titular trabaja para que la información del sitio sea correcta y esté actualizada, pero no garantiza la
          ausencia de errores ni la disponibilidad continua del servicio, y no responde de los daños derivados de
          interrupciones, fallos técnicos, virus o uso indebido del sitio por parte del usuario.
        </p>
        <p>
          Los enlaces a sitios de terceros se ofrecen solo a título informativo. El titular no controla ni responde
          de sus contenidos, y retirará cualquier enlace en cuanto tenga conocimiento efectivo de que remite a
          contenidos ilícitos.
        </p>
      </section>

      <section>
        <h2 className="h2">5. Protección de datos</h2>
        <p>
          Los datos personales que facilites (registro, pedidos, devoluciones e incidencias) se tratan conforme al
          Reglamento (UE) 2016/679 (RGPD) y a la Ley Orgánica 3/2018 (LOPDGDD), con la única finalidad de gestionar tu
          cuenta y tus compras. Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición,
          limitación y portabilidad escribiendo a{" "}
          {s.contactEmail ? <a href={`mailto:${s.contactEmail}`} className="underline">{s.contactEmail}</a> : <Dato value="" falta="Email: rellénalo en Ajustes → Datos fiscales" />}.
        </p>
      </section>

      <section>
        <h2 className="h2">6. Legislación aplicable y jurisdicción</h2>
        <p>
          Este aviso legal se rige por la legislación española. Para cualquier controversia, las partes se someten a
          los juzgados y tribunales de <Dato value={s.jurisdictionCity} falta="Ciudad: rellénala en Ajustes → Datos fiscales" />, salvo que el usuario tenga
          la condición de consumidor, en cuyo caso será competente el juzgado de su domicilio.
        </p>
      </section>
    </article>
  );
}
