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
  invoiceSeries: string;
};

export function brandingUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/branding/${path}`;
}

/** Nombre y logo de la tienda (una consulta por petición). */
export const getStoreSettings = cache(async (): Promise<StoreSettings> => {
  const supabase = await createClient();
  const { data } = await supabase.from("store_settings").select("store_name, logo_path, legal_name, tax_id, fiscal_address, invoice_series").maybeSingle();
  return {
    storeName: data?.store_name ?? "Spazio en Blanco",
    logoPath: data?.logo_path ?? null,
    logoUrl: data?.logo_path ? brandingUrl(data.logo_path) : null,
    legalName: data?.legal_name ?? null,
    taxId: data?.tax_id ?? null,
    fiscalAddress: data?.fiscal_address ?? null,
    invoiceSeries: data?.invoice_series ?? "FS",
  };
});
