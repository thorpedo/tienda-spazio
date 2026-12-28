"use server";

import { createHash } from "node:crypto";
import { clientIp } from "@/lib/client-ip";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { orderShipping } from "@/lib/shipping";
import { includedTax } from "@/lib/tax";
import { loadShippingTypes, rateFor } from "@/lib/shipping-types";
import { availableMethods, createAttempt, loadPaymentSettings } from "@/lib/payments";
import { MAX_LINES, UUID_RE } from "./limits";

export type CheckoutState = { error?: string };

const MAX_QTY_PER_VARIANT = 10;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

/** Texto del formulario recortado y con longitud máxima. */
function field(fd: FormData, name: string, max: number) {
  return String(fd.get(name) ?? "").trim().slice(0, max);
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

/** Máx. 5 pedidos cada 15 min por IP y 5 por hora por email. */
async function withinRateLimit(db: ReturnType<typeof createAdminClient>, email: string) {
  const ip = (await clientIp()) || "desconocida";
  const checks = [
    db.rpc("rate_limit_hit", { p_bucket: `checkout:ip:${hash(ip)}`, p_max: 5, p_window_seconds: 15 * 60 }),
    db.rpc("rate_limit_hit", { p_bucket: `checkout:email:${hash(email)}`, p_max: 5, p_window_seconds: 60 * 60 }),
  ];
  const results = await Promise.all(checks);
  // Si la función aún no existe (migración sin aplicar) no bloqueamos la venta.
  return results.every((r) => r.error || r.data !== false);
}

/**
 * Crea el pedido en estado "pendiente de pago". Los precios y el stock se
 * comprueban SIEMPRE en el servidor; lo que manda el navegador solo es
 * qué variantes y cuántas.
 *
 * Pago con tarjeta o Bizum (TPV Getnet): se crea un intento de cobro y se
 * manda al cliente a /pago/[intento], que le redirige a la página del banco.
 * La notificación del TPV (/api/pagos/getnet) llama a mark_order_paid.
 * Pago manual (transferencia): el equipo lo marca como pagado a mano.
 */
export async function placeOrder(_prev: CheckoutState, fd: FormData): Promise<CheckoutState> {
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("cart") ?? "[]"));
  } catch {
    return { error: "Carrito no válido" };
  }
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return { error: "Carrito no válido" };

  // Agrupa por variante (una misma variante repetida no puede saltarse el control de stock)
  const qty = new Map<string, number>();
  for (const l of raw as { variantId?: unknown; quantity?: unknown }[]) {
    if (typeof l?.variantId !== "string" || !UUID_RE.test(l.variantId)) continue;
    if (!Number.isInteger(l.quantity) || (l.quantity as number) <= 0) continue;
    qty.set(l.variantId, (qty.get(l.variantId) ?? 0) + (l.quantity as number));
  }
  if (!qty.size) return { error: "El carrito está vacío" };
  for (const q of qty.values()) {
    if (q > MAX_QTY_PER_VARIANT) return { error: `Máximo ${MAX_QTY_PER_VARIANT} unidades por artículo. Para pedidos grandes, escríbenos.` };
  }
  const lines = [...qty].map(([variantId, quantity]) => ({ variantId, quantity }));

  const email = field(fd, "email", 254).toLowerCase();
  const address = {
    name: field(fd, "name", 120),
    line1: field(fd, "line1", 200),
    line2: field(fd, "line2", 200),
    postal_code: field(fd, "postal_code", 10),
    city: field(fd, "city", 100),
    province: field(fd, "province", 100),
    country: "España",
    phone: field(fd, "phone", 20),
  };
  if (!email || !address.name || !address.line1 || !address.postal_code || !address.city) {
    return { error: "Completa email, nombre y dirección" };
  }
  if (fd.get("accept_terms") !== "1") return { error: "Tienes que aceptar los términos y condiciones" };
  if (!EMAIL_RE.test(email)) return { error: "Revisa el email" };
  if (!/^\d{5}$/.test(address.postal_code)) return { error: "El código postal debe tener 5 cifras" };
  if (address.phone && !/^[+\d][\d\s-]{5,19}$/.test(address.phone)) return { error: "Revisa el teléfono" };

  const db = createAdminClient();
  const methods = availableMethods(await loadPaymentSettings(db));
  const payment = String(fd.get("payment_method") ?? (methods.card ? "card" : "manual"));
  if (!(payment === "card" && methods.card) && !(payment === "bizum" && methods.bizum) && !(payment === "manual" && methods.manual)) {
    return { error: "Elige una forma de pago" };
  }
  const viaTpv = payment !== "manual";

  if (!(await withinRateLimit(db, email))) {
    return { error: "Has hecho demasiados pedidos seguidos. Espera unos minutos o escríbenos." };
  }
  const { data: variants, error } = await db
    .from("product_variants")
    .select("id, sku, options, price_cents, stock_on_hand, is_active, products!inner(name, status, base_price_cents, tax_rate, shipping_type_id)")
    .in("id", lines.map((l) => l.variantId));
  if (error) return { error: "No se pudo comprobar el carrito, inténtalo de nuevo" };

  const types = await loadShippingTypes(db).catch((e) => {
    console.error("placeOrder", e);
    return null;
  });
  if (!types) return { error: "No se pudieron calcular los gastos de envío, inténtalo de nuevo" };

  const items = [];
  const rates = [];
  for (const line of lines) {
    const v = variants?.find((x) => x.id === line.variantId);
    const product = v?.products as unknown as { name: string; status: string; base_price_cents: number; tax_rate: number; shipping_type_id: string | null } | undefined;
    if (!v || !product || !v.is_active || product.status !== "active") {
      return { error: "Algún artículo del carrito ya no está disponible" };
    }
    if (v.stock_on_hand < line.quantity) {
      return { error: `Solo quedan ${v.stock_on_hand} uds. de ${product.name}` };
    }
    rates.push(rateFor(types, product.shipping_type_id));
    items.push({
      variant_id: v.id,
      product_name: product.name,
      sku: v.sku,
      options: v.options,
      unit_price_cents: v.price_cents ?? product.base_price_cents,
      quantity: line.quantity,
      tax_rate: Number(product.tax_rate),
    });
  }

  const subtotal = items.reduce((s, i) => s + i.unit_price_cents * i.quantity, 0);
  const { cents: shipping } = orderShipping(rates, subtotal);
  // Nunca cobramos un total distinto del que el cliente tenía en pantalla
  if (Number(fd.get("expected_total") || NaN) !== subtotal + shipping) {
    return { error: "Han cambiado los precios o los gastos de envío. Revisa el nuevo total y vuelve a confirmar." };
  }
  // Precios con IVA incluido: desglosamos el impuesto contenido
  const tax = includedTax(items.map((i) => ({ cents: i.unit_price_cents * i.quantity, taxRate: i.tax_rate })), shipping);
  const user = await getUser();

  const { data: order, error: oErr } = await db
    .from("orders")
    .insert({
      customer_id: user?.id ?? null,
      email,
      subtotal_cents: subtotal,
      shipping_cents: shipping,
      tax_cents: tax,
      total_cents: subtotal + shipping,
      shipping_address: address,
      billing_address: address,
      payment_provider: viaTpv ? "getnet" : "manual",
    })
    .select("id, number, total_cents")
    .single();
  if (oErr) return { error: "No se pudo crear el pedido" };

  const { error: iErr } = await db.from("order_items").insert(
    items.map(({ variant_id, product_name, sku, options, unit_price_cents, quantity }) => ({
      order_id: order.id, variant_id, product_name, sku, options, unit_price_cents, quantity,
    })),
  );
  if (iErr) {
    await db.from("orders").delete().eq("id", order.id);
    return { error: "No se pudo crear el pedido" };
  }

  if (!viaTpv) redirect(`/pedido-confirmado?n=${order.number}`);

  // De paso, cancela pedidos por TPV abandonados (si la migración no está, no pasa nada)
  await db.rpc("expire_tpv_orders");
  const attemptId = await createAttempt(db, order, payment as "card" | "bizum", methods.testMode);
  if (!attemptId) {
    await db.from("orders").delete().eq("id", order.id);
    return { error: "No se pudo iniciar el pago. Inténtalo de nuevo en unos minutos." };
  }
  redirect(`/pago/${attemptId}`);
}
