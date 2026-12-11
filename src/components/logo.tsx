import type { StoreSettings } from "@/lib/settings";

/** Logo de la tienda; si no hay, el nombre en texto. */
export function Logo({ settings, className = "h-8" }: { settings: StoreSettings; className?: string }) {
  if (settings.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={settings.logoUrl} alt={settings.storeName} className={`${className} w-auto object-contain`} />;
  }
  return <span className="uppercase tracking-[0.35em]">{settings.storeName}</span>;
}
