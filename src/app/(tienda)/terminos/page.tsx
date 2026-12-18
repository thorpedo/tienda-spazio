import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import { LEGAL, RETURN_WINDOW_DAYS } from "@/lib/legal";
import { createClient } from "@/lib/supabase/server";
import { loadShippingTypes } from "@/lib/shipping-types";
import { rateText } from "@/lib/shipping";

export const metadata = { title: "Términos y condiciones", alternates: { canonical: "/terminos" } };

/** Muestra el valor o, si falta, un marcador visible para rellenarlo. */
function Dato({ value, falta }: { value: string | null | undefined; falta: string }) {
  if (value && value.trim()) return <>{value}</>;
  return <span className="bg-amber-100 px-1 text-amber-800">[{falta}]</span>;
}

export default async function TerminosPage() {
  const s = await getStoreSettings();
  // Si no se pueden leer las tarifas, el resto de las condiciones se sigue viendo
  const envios = await loadShippingTypes(await createClient()).catch(() => []);
  const titular = <Dato value={s.legalName} falta="Razón social: rellénala en Ajustes → Datos fiscales" />;
  const email = s.contactEmail ? (
    <a href={`mailto:${s.contactEmail}`} className="underline">{s.contactEmail}</a>
  ) : (
    <Dato value="" falta="Email: rellénalo en Ajustes → Datos fiscales" />
  );
  const direccion = <Dato value={s.fiscalAddress} falta="Dirección: rellénala en Ajustes → Datos fiscales" />;

  return (
    <article className="mx-auto max-w-3xl space-y-8 text-sm leading-relaxed text-stone-700">
      <header>
        <h1 className="h1 mb-2 text-ink">Términos y condiciones de compra</h1>
        <p className="text-xs text-stone-400">Última actualización: {LEGAL.termsUpdatedAt}</p>
      </header>

      <section>
        <h2 className="h2">1. Quiénes somos</h2>
        <p>
          Estas condiciones regulan las compras realizadas en{" "}
          <a href={`https://${LEGAL.website}`} className="underline">{LEGAL.website}</a>, tienda online de{" "}
          {s.storeName}, cuyo titular es {titular}, con NIF{" "}
          <Dato value={s.taxId} falta="NIF: rellénalo en Ajustes → Datos fiscales" /> y domicilio en{" "}
          <span className="whitespace-pre-line">{direccion}</span>. Puedes contactar con nosotros en {email}
          {s.contactPhone ? <> o en el teléfono {s.contactPhone}</> : null}. El resto de datos del titular figuran en
          el <Link href="/aviso-legal" className="underline">aviso legal</Link>.
        </p>
      </section>

      <section>
        <h2 className="h2">2. Ámbito y aceptación</h2>
        <p className="mb-3">
          Estas condiciones se aplican a todos los pedidos hechos en la tienda por consumidores y usuarios, conforme
          al Real Decreto Legislativo 1/2007 (Ley General para la Defensa de los Consumidores y Usuarios) y a la Ley
          34/2002 de Servicios de la Sociedad de la Información. Para comprar hay que ser mayor de edad.
        </p>
        <p>
          Al hacer un pedido, el cliente declara haber leído y aceptado estas condiciones en la versión publicada en
          ese momento. Podemos actualizarlas, pero cada pedido se rige por las vigentes cuando se hizo. El contrato se
          formaliza en español.
        </p>
      </section>

      <section>
        <h2 className="h2">3. Productos y precios</h2>
        <p className="mb-3">
          Las fichas de producto describen sus características principales. Las fotografías son orientativas y
          pueden existir pequeñas diferencias de color según la pantalla. La oferta está limitada al stock disponible.
        </p>
        <p>
          Todos los precios están en euros e incluyen el IVA. Los gastos de envío se muestran por separado en el
          carrito antes de confirmar el pedido. Si por un error evidente un producto apareciera con un precio
          manifiestamente incorrecto, te avisaremos y podrás confirmar la compra al precio correcto o cancelarla sin
          coste.
        </p>
      </section>

      <section>
        <h2 className="h2">4. Proceso de compra</h2>
        <ol className="mb-3 list-decimal space-y-1 pl-5">
          <li>Añade los productos al carrito y revisa unidades, precio y gastos de envío.</li>
          <li>Indica tu email y la dirección de envío. Puedes comprar con o sin cuenta.</li>
          <li>Acepta estas condiciones y pulsa «Pedido con obligación de pago».</li>
          <li>Recibirás el número de pedido en pantalla y la confirmación con las instrucciones de pago.</li>
        </ol>
        <p>
          Antes de confirmar puedes corregir cualquier dato volviendo al carrito. El pedido queda guardado en tu
          cuenta (si la tienes) y puedes descargar el recibo o la factura desde «Mi cuenta» una vez pagado.
        </p>
      </section>

      <section>
        <h2 className="h2">5. Pago</h2>
        <p>
          El pago se realiza por los medios que se indiquen en el proceso de compra o en la confirmación del pedido.
          El pedido no se prepara hasta recibir el pago. Si, una vez recibido el pago, algún producto se hubiera
          agotado, te avisaremos y te devolveremos el importe correspondiente por el mismo medio de pago en un plazo
          máximo de 14 días.
        </p>
      </section>

      <section>
        <h2 className="h2">6. Envíos</h2>
        <p className="mb-3">
          Por ahora solo enviamos a direcciones de España. Los gastos de envío dependen del producto y se muestran en
          el carrito antes de confirmar el pedido. Si un pedido lleva productos con distintos tipos de envío, se cobra
          un solo envío, el de mayor importe.{envios.length > 0 && " Tarifas (IVA incluido):"}
        </p>
        {envios.length > 0 && (
          <ul className="mb-3 list-disc space-y-1 pl-5">
            {envios.map((e) => <li key={e.id}>{e.name}: {rateText(e)}.</li>)}
          </ul>
        )}
        <p>
          Preparamos los pedidos en cuanto se confirma el pago. Salvo que se indique otro plazo, la entrega se hará
          como máximo en 30 días naturales desde la confirmación del pedido. Si no pudiéramos cumplir ese plazo te lo
          comunicaremos y podrás cancelar el pedido con el reembolso íntegro de lo pagado. Al recibirlo, revisa el
          paquete y, si llega dañado o le falta algo, avísanos lo antes posible desde «Mi cuenta» o en {email}.
        </p>
      </section>

      <section>
        <h2 className="h2">7. Derecho de desistimiento y devoluciones</h2>
        <p className="mb-3">
          Como consumidor, tienes derecho a desistir del contrato en un plazo de 14 días naturales sin necesidad de
          justificación. En {s.storeName} ampliamos ese plazo a <strong>{RETURN_WINDOW_DAYS} días naturales</strong>{" "}
          desde el día en que tú, o un tercero indicado por ti distinto del transportista, recibís los productos.
        </p>
        <p className="mb-3">
          <strong>Cómo devolver:</strong> si tienes cuenta, pide la devolución desde «Mi cuenta» → tu pedido →
          «Solicitar devolución». También puedes enviarnos una declaración inequívoca a {email} o usar el formulario
          de desistimiento que aparece al final de esta página (su uso no es obligatorio). Te indicaremos cómo y dónde
          enviar los productos, que deberás remitir en un plazo máximo de 14 días naturales desde que nos comuniques
          tu decisión.
        </p>
        <p className="mb-3">
          <strong>Reembolso:</strong> te devolveremos todos los pagos recibidos, incluidos los gastos de envío
          iniciales (salvo el sobrecoste si elegiste un envío distinto del estándar), en un plazo máximo de 14 días
          naturales desde que nos comuniques el desistimiento, por el mismo medio de pago que usaste. Podemos retener
          el reembolso hasta recibir los productos o hasta que acredites su envío. Los gastos directos de la
          devolución corren a tu cargo, salvo que el producto sea defectuoso o no corresponda con lo pedido.
        </p>
        <p>
          Los productos deben devolverse en buen estado. Solo respondes de la disminución de valor que resulte de una
          manipulación distinta de la necesaria para comprobar su naturaleza, características y funcionamiento. No
          cabe el desistimiento en productos confeccionados según tus especificaciones o claramente personalizados,
          ni en productos precintados que, por razones de higiene o protección de la salud, se hayan desprecintado
          tras la entrega.
        </p>
      </section>

      <section>
        <h2 className="h2">8. Garantía</h2>
        <p>
          Todos los productos tienen la garantía legal de conformidad de 3 años desde la entrega, según los artículos
          114 y siguientes de la Ley General para la Defensa de los Consumidores y Usuarios. Si un producto no es
          conforme con el contrato (defectuoso, distinto de lo pedido o dañado en el transporte), escríbenos desde
          «Mi cuenta» o a {email} y, a tu elección, lo repararemos o sustituiremos sin coste, o, si eso no es posible
          o proporcionado, te haremos una rebaja del precio o la resolución del contrato con el reembolso.
        </p>
      </section>

      <section>
        <h2 className="h2">9. Cuenta de cliente</h2>
        <p>
          Eres responsable de que los datos de tu cuenta sean correctos y de guardar tu contraseña. Podemos
          suspender cuentas usadas de forma fraudulenta o contraria a estas condiciones. Puedes pedir el cierre de tu
          cuenta escribiendo a {email}.
        </p>
      </section>

      <section>
        <h2 className="h2">10. Protección de datos</h2>
        <p>
          Usamos tus datos solo para gestionar tu cuenta, tus pedidos, devoluciones e incidencias, y para cumplir
          nuestras obligaciones legales y fiscales, conforme al RGPD y a la LOPDGDD. Más información en el{" "}
          <Link href="/aviso-legal" className="underline">aviso legal</Link>.
        </p>
      </section>

      <section>
        <h2 className="h2">11. Atención al cliente y reclamaciones</h2>
        <p>
          Para cualquier duda, queja o reclamación puedes abrir una incidencia desde «Mi cuenta» o escribirnos a{" "}
          {email}
          {s.contactPhone ? <>, o llamar al {s.contactPhone}</> : null}. Respondemos lo antes posible y, en todo caso,
          en el plazo máximo de un mes. Tenemos hojas de reclamaciones a disposición de los consumidores que las
          soliciten. También puedes acudir a los servicios de consumo de tu comunidad autónoma.
        </p>
      </section>

      <section>
        <h2 className="h2">12. Legislación aplicable y jurisdicción</h2>
        <p>
          Estas condiciones se rigen por la legislación española. Si eres consumidor, serán competentes los juzgados
          y tribunales de tu domicilio. En los demás casos, las partes se someten a los juzgados y tribunales de{" "}
          <Dato value={s.jurisdictionCity} falta="Ciudad: rellénala en Ajustes → Datos fiscales" />.
        </p>
      </section>

      <section>
        <h2 className="h2">Formulario de desistimiento</h2>
        <p className="mb-3 text-xs text-stone-500">
          Solo debes cumplimentar y enviar este formulario si deseas desistir del contrato.
        </p>
        <div className="card space-y-2">
          <p>
            A la atención de {titular}, <span className="whitespace-pre-line">{direccion}</span>, {email}:
          </p>
          <p>
            Por la presente le comunico que desisto de mi contrato de venta del siguiente bien: ____________________
          </p>
          <p>Pedido el / recibido el: ____________________ · Número de pedido: ____________________</p>
          <p>Nombre del consumidor: ____________________</p>
          <p>Domicilio del consumidor: ____________________</p>
          <p>Firma del consumidor (solo si el formulario se presenta en papel): ____________________</p>
          <p>Fecha: ____________________</p>
        </div>
      </section>
    </article>
  );
}
