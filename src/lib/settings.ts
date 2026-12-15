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
  payments: PaymentSettings;
};

export type PaymentSettings = {
  tpvEnabled: boolean;
  tpvTestMode: boolean;
  bizumEnabled: boolean;
  manualEnabled: boolean;
  manualInstructions: string | null;
  lastNotificationAt: string | null;
};

/** Ajustes de pago a partir de la fila de store_settings (valores seguros si falta la migración). */
export function paymentSettingsFrom(data: Record<string, unknown> | null | undefined): PaymentSettings {
  const tpvEnabled = data?.tpv_enabled === true;
  return {
    tpvEnabled,
    tpvTestMode: data?.tpv_test_mode !== false,
    bizumEnabled: tpvEnabled && data?.tpv_bizum_enabled === true,
    // Sin la migración aplicada todo sigue como antes: solo pago manual.
    manualEnabled: data?.manual_payment_enabled !== false || !tpvEnabled,
    manualInstructions: (data?.manual_payment_instructions as string | null) ?? null,
    lastNotificationAt: (data?.tpv_last_notification_at as string | null) ?? null,
  };
}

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
    payments: paymentSettingsFrom(data),
  };
});
