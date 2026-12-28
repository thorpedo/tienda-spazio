import { LEGAL, RETURN_WINDOW_DAYS } from "@/lib/legal";
import { createClient } from "@supabase/supabase-js";
import type { ShippingRate } from "@/lib/shipping";
import type { StoreSettings } from "@/lib/settings";

/** Dominio principal: siempre este en canónicas, Open Graph y datos estructurados. */
export const SITE_URL = `https://${LEGAL.website}`;

/**
 * Descripción de la tienda para Google, redes sociales y buscadores con IA.
 * Debe decir en una o dos frases qué se vende y a quién: es lo que más pesa para salir en búsquedas.
 */
export const STORE_DESCRIPTION = `Spazio en Blanco: artesanía y cursos. Tienda online con envíos a toda España y devoluciones en ${RETURN_WINDOW_DAYS} días.`;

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

/** Política de envío (schema.org) con la tarifa del producto, igual que la calcula el carrito. */
export function shippingDetails(rate: ShippingRate, priceCents: number) {
  const cost = rate.freeFromCents !== null && priceCents >= rate.freeFromCents ? 0 : rate.priceCents;
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: (cost / 100).toFixed(2), currency: "EUR" },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "ES" },
  };
}

/** Cliente anónimo sin cookies (sitemap, llms.txt): solo ve lo que la RLS deja ver al público. */
export function publicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Datos estructurados de la tienda (va en la portada; las demás páginas la citan por su @id). */
export function storeJsonLd(settings: StoreSettings) {
  return {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": `${SITE_URL}/#tienda`,
    name: settings.storeName,
    url: `${SITE_URL}/`,
    description: STORE_DESCRIPTION,
    ...(settings.logoUrl && { logo: settings.logoUrl }),
    ...(settings.legalName && { legalName: settings.legalName }),
    ...(settings.taxId && { vatID: settings.taxId }),
    ...(settings.contactEmail && { email: settings.contactEmail }),
    ...(settings.contactPhone && { telephone: settings.contactPhone }),
    ...(settings.fiscalAddress && { address: settings.fiscalAddress }),
    areaServed: "ES",
    currenciesAccepted: "EUR",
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
