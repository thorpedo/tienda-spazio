import { LEGAL, RETURN_WINDOW_DAYS } from "@/lib/legal";
import { euros, FREE_SHIPPING_FROM_CENTS, SHIPPING_CENTS } from "@/lib/format";

/** Dominio principal: siempre este en canónicas, Open Graph y datos estructurados. */
export const SITE_URL = `https://${LEGAL.website}`;

/**
 * Descripción de la tienda para Google, redes sociales y buscadores con IA.
 * Debe decir en una o dos frases qué se vende y a quién: es lo que más pesa para salir en búsquedas.
 */
export const STORE_DESCRIPTION = `Spazio en Blanco: artesanía y cursos. Tienda online con envíos a toda España, envío gratis a partir de ${euros(FREE_SHIPPING_FROM_CENTS).replace(",00", "")} y devoluciones en ${RETURN_WINDOW_DAYS} días.`;

/** Etiqueta de metadatos para páginas privadas: que no salgan nunca en buscadores. */
export const NO_INDEX = { index: false, follow: false } as const;

/** Inserta un bloque JSON-LD escapando "<" para que no pueda cerrar la etiqueta <script>. */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

/** Política de envío (schema.org) a partir de las mismas constantes que usa el carrito. */
export function shippingDetails(priceCents: number) {
  const cost = priceCents >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: (cost / 100).toFixed(2), currency: "EUR" },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "ES" },
  };
}

/** Política de devolución (schema.org), igual que en los términos y condiciones. */
export const RETURN_POLICY = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "ES",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: RETURN_WINDOW_DAYS,
  returnMethod: "https://schema.org/ReturnByMail",
  returnFees: "https://schema.org/ReturnShippingFees",
  merchantReturnLink: `${SITE_URL}/terminos`,
};
