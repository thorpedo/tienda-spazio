"use server";

import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { FREE_SHIPPING_FROM_CENTS, SHIPPING_CENTS } from "@/lib/format";

export type CheckoutState = { error?: string };

/**
 * Crea el pedido en estado "pendiente de pago". Los precios y el stock se
 * comprueban SIEMPRE en el servidor; lo que manda el navegador solo es
 * qué variantes y cuántas.
 *
 * Pasarela de pago: cuando conectes Stripe/Redsys, crea aquí la sesión de pago
 * y redirige a ella; su webhook llamará a mark_order_paid (que descuenta stock).
 */
export async function placeOrder(_prev: CheckoutState, fd: FormData): Promise<CheckoutState> {
  let lines: { variantId: string; quantity: number }[];
  try {
    lines = JSON.parse(String(fd.get("cart") ?? "[]"));
  } catch {
    return { error: "Carrito no válido" };
  }
  lines = lines.filter((l) => typeof l.variantId === "string" && Number.isInteger(l.quantity) && l.quantity > 0);
  if (!lines.length) return { error: "El carrito está vacío" };

  const email = String(fd.get("email") ?? "").trim();
  const address = {
    name: String(fd.get("name") ?? "").trim(),
    line1: String(fd.get("line1") ?? "").trim(),
    line2: String(fd.get("line2") ?? "").trim(),
    postal_code: String(fd.get("postal_code") ?? "").trim(),
    city: String(fd.get("city") ?? "").trim(),
    province: String(fd.get("province") ?? "").trim(),
    country: "España",
    phone: String(fd.get("phone") ?? "").trim(),
  };
  if (!email || !address.name || !address.line1 || !address.postal_code || !address.city) {
    return { error: "Completa email, nombre y dirección" };
  }

  const db = createAdminClient();
  const { data: variants, error } = await db
    .from("product_variants")
    .select("id, sku, options, price_cents, stock_on_hand, is_active, products!inner(name, status, base_price_cents, tax_rate)")
    .in("id", lines.map((l) => l.variantId));
  if (error) return { error: "No se pudo comprobar el carrito, inténtalo de nuevo" };

  const items = [];
  for (const line of lines) {
    const v = variants?.find((x) => x.id === line.variantId);
    const product = v?.products as unknown as { name: string; status: string; base_price_cents: number; tax_rate: number } | undefined;
    if (!v || !product || !v.is_active || product.status !== "active") {
      return { error: "Algún artículo del carrito ya no está disponible" };
    }
    if (v.stock_on_hand < line.quantity) {
      return { error: `Solo quedan ${v.stock_on_hand} uds. de ${product.name}` };
    }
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
  const shipping = subtotal >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
  // Precios con IVA incluido: desglosamos el impuesto contenido
  const tax = Math.round(items.reduce((s, i) => s + (i.unit_price_cents * i.quantity * i.tax_rate) / (100 + i.tax_rate), 0) + (shipping * 21) / 121);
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
      payment_provider: "manual",
    })
    .select("id, number")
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

  redirect(`/pedido-confirmado?n=${order.number}`);
}
