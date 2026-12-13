import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type StoreSettings = {
  storeName: string;
  logoUrl: string | null;
  logoPath: string | null;
  legalName: string | null;
  taxId: string | null;
  fiscalAddress: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  holderType: "sociedad" | "autonomo";
  registryInfo: string | null;
  jurisdictionCity: string | null;
  invoiceSeries: string;
};

export function brandingUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/branding/${path}`;
}

/** Nombre y logo de la tienda (una consulta por petición). */
export const getStoreSettings = cache(async (): Promise<StoreSettings> => {
  const supabase = await createClient();
  const { data } = await supabase.from("store_settings").select("*").maybeSingle();
  return {
    storeName: data?.store_name ?? "Spazio en Blanco",
    logoPath: data?.logo_path ?? null,
    logoUrl: data?.logo_path ? brandingUrl(data.logo_path) : null,
    legalName: data?.legal_name ?? null,
    taxId: data?.tax_id ?? null,
    fiscalAddress: data?.fiscal_address ?? null,
    // "*" para no romper la tienda si aún no se ha aplicado la migración de datos legales
    contactEmail: data?.contact_email ?? null,
    contactPhone: data?.contact_phone ?? null,
    holderType: data?.holder_type === "autonomo" ? "autonomo" : "sociedad",
    registryInfo: data?.registry_info ?? null,
    jurisdictionCity: data?.jurisdiction_city ?? null,
    invoiceSeries: data?.invoice_series ?? "FS",
  };
});
