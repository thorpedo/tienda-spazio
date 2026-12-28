export function euros(cents: number | null | undefined) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format((cents ?? 0) / 100);
}

/** "12,50" o "12.5" -> 1250 */
export function toCents(value: FormDataEntryValue | null): number | null {
  if (value == null || String(value).trim() === "") return null;
  const n = Number(String(value).replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function centsToInput(cents: number | null | undefined) {
  return cents == null ? "" : (cents / 100).toFixed(2);
}

export function fecha(value: string | null | undefined, withTime = true) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "short",
    ...(withTime ? { timeStyle: "short" } : {}),
    timeZone: "Europe/Madrid",
  }).format(new Date(value));
}

/** Diferencia en ms entre la hora de Madrid y UTC en un instante dado (1 h en invierno, 2 h en verano). */
function madridOffset(ms: number) {
  const parts = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Madrid" }).format(new Date(ms));
  return Date.parse(`${parts.replace(" ", "T")}Z`) - Math.floor(ms / 1000) * 1000;
}

/** Valor de un <input type="datetime-local"> en hora de Madrid -> ISO en UTC, o null si no es una fecha. */
export function madridToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const asUtc = Date.parse(`${local}:00Z`);
  if (Number.isNaN(asUtc)) return null;
  const guess = asUtc - madridOffset(asUtc);
  return new Date(asUtc - madridOffset(guess)).toISOString();
}

/** ISO -> "2027-01-15T18:30" en hora de Madrid, para <input type="datetime-local">. */
export function isoToMadrid(iso: string) {
  const ms = Date.parse(iso);
  return new Date(ms + madridOffset(ms)).toISOString().slice(0, 16);
}

/** "viernes, 15 de enero de 2027, 18:30–20:30", o las dos fechas completas si acaba otro día. */
export function eventDates(startsAt: string, endsAt: string | null) {
  const day = new Intl.DateTimeFormat("es-ES", { dateStyle: "full", timeZone: "Europe/Madrid" });
  const time = new Intl.DateTimeFormat("es-ES", { timeStyle: "short", timeZone: "Europe/Madrid" });
  const start = new Date(startsAt);
  const first = `${day.format(start)}, ${time.format(start)}`;
  if (!endsAt) return first;
  const end = new Date(endsAt);
  if (day.format(start) === day.format(end)) return `${first}–${time.format(end)}`;
  return `${first} – ${day.format(end)}, ${time.format(end)}`;
}

export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function optionsLabel(options: Record<string, string> | null | undefined) {
  if (!options) return "";
  return Object.entries(options)
    .map(([k, v]) => `${k}: ${v}`)
    .join(" · ");
}

/** "talla=M, color=Blanco" -> {talla:"M", color:"Blanco"} */
export function parseOptions(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of text.split(",")) {
    const [k, ...rest] = part.split("=");
    if (k?.trim() && rest.join("=").trim()) out[k.trim()] = rest.join("=").trim();
  }
  return out;
}

export function optionsToText(options: Record<string, string> | null | undefined) {
  return Object.entries(options ?? {})
    .map(([k, v]) => `${k}=${v}`)
    .join(", ");
}

export function imageUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/${path}`;
}

export const LABELS: Record<string, Record<string, string>> = {
  product_status: { draft: "Borrador", active: "Publicado", archived: "Archivado" },
  order_status: {
    pending: "Pendiente de pago",
    paid: "Pagado",
    processing: "Preparando",
    shipped: "Enviado",
    delivered: "Entregado",
    cancelled: "Cancelado",
  },
  payment_status: {
    unpaid: "Sin pagar",
    paid: "Pagado",
    partially_refunded: "Reembolso parcial",
    refunded: "Reembolsado",
    failed: "Fallido",
  },
  return_status: {
    requested: "Solicitada",
    approved: "Aprobada",
    rejected: "Rechazada",
    received: "Recibida",
    refunded: "Reembolsada",
    closed: "Cerrada",
  },
  return_reason: {
    size: "Talla",
    defective: "Defectuoso",
    not_as_described: "No es como se describe",
    wrong_item: "Artículo equivocado",
    changed_mind: "Ya no lo quiero",
    other: "Otro",
  },
  item_condition: { pending: "Sin revisar", resellable: "Revendible", damaged: "Dañado" },
  refund_status: { pending: "Pendiente", succeeded: "Hecho", failed: "Fallido" },
  refund_method: {
    original_payment: "Mismo medio de pago",
    store_credit: "Vale de tienda",
    bank_transfer: "Transferencia",
    manual: "Manual",
  },
  incident_type: {
    shipping_delay: "Retraso de envío",
    lost_package: "Paquete perdido",
    damaged_in_transit: "Dañado en transporte",
    wrong_item: "Artículo equivocado",
    missing_item: "Falta un artículo",
    quality: "Calidad",
    billing: "Facturación",
    other: "Otro",
  },
  incident_status: {
    open: "Abierta",
    in_progress: "En curso",
    waiting_customer: "Esperando cliente",
    resolved: "Resuelta",
    closed: "Cerrada",
  },
  incident_priority: { low: "Baja", normal: "Normal", high: "Alta", urgent: "Urgente" },
  stock_movement_type: {
    purchase: "Entrada proveedor",
    adjustment: "Ajuste",
    sale: "Venta",
    sale_cancel: "Cancelación",
    return: "Devolución",
    damaged: "Baja / merma",
  },
};

export function label(group: string, value: string | null | undefined) {
  if (!value) return "—";
  return LABELS[group]?.[value] ?? value;
}
