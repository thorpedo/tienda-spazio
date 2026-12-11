import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from "pdf-lib";
import { euros, fecha, label, optionsLabel } from "@/lib/format";
import type { StoreSettings } from "@/lib/settings";

type Address = { name?: string; line1?: string; line2?: string; city?: string; postal_code?: string; province?: string; country?: string; phone?: string };
type Item = { product_name: string; sku: string; options: Record<string, string>; unit_price_cents: number; quantity: number; total_cents: number };
type Refund = { amount_cents: number; status: string; created_at: string };

export type ReceiptOrder = {
  number: number; email: string; created_at: string; paid_at: string | null; status: string; payment_status: string;
  payment_reference: string | null; invoice_number: string | null; invoiced_at: string | null; subtotal_cents: number; shipping_cents: number; discount_cents: number;
  tax_cents: number; total_cents: number; refunded_cents: number; shipping_address: Address | null;
  order_items: Item[]; refunds?: Refund[];
};

const INK = rgb(0.07, 0.07, 0.07);
const GREY = rgb(0.45, 0.43, 0.41);
const LINE = rgb(0.9, 0.89, 0.88);

// Las fuentes estándar de PDF solo admiten WinAnsi: quitamos lo que no se pueda pintar.
const safe = (s: string) => s.replace(/[^\x20-\x7E -ÿ€–—‘’“”•…]/g, "");

async function loadLogo(pdf: PDFDocument, url: string | null): Promise<PDFImage | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    const type = res.headers.get("content-type") ?? "";
    if (type.includes("png") || url.endsWith(".png")) return await pdf.embedPng(bytes);
    if (type.includes("jpeg") || /\.jpe?g$/.test(url)) return await pdf.embedJpg(bytes);
    return null; // SVG/WEBP no se pueden incrustar: usamos el nombre de la tienda
  } catch {
    return null;
  }
}

export async function buildReceiptPdf(order: ReceiptOrder, settings: StoreSettings): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const isInvoice = Boolean(settings.legalName && settings.taxId && order.invoice_number);
  const docTitle = isInvoice ? "FACTURA SIMPLIFICADA" : "RECIBO";
  pdf.setTitle(isInvoice ? `Factura ${order.invoice_number}` : `Recibo pedido #${order.number}`);
  pdf.setAuthor(settings.storeName);
  let page = pdf.addPage([595.28, 841.89]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const M = 50;
  const W = page.getWidth() - M * 2;
  let y = page.getHeight() - M;

  const text = (s: string, x: number, yy: number, opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb> } = {}) =>
    page.drawText(safe(s), { x, y: yy, size: opts.size ?? 10, font: opts.f ?? font, color: opts.color ?? INK });
  const right = (s: string, xRight: number, yy: number, opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb> } = {}) => {
    const f = opts.f ?? font;
    text(s, xRight - f.widthOfTextAtSize(safe(s), opts.size ?? 10), yy, opts);
  };
  const hr = (yy: number) => page.drawLine({ start: { x: M, y: yy }, end: { x: M + W, y: yy }, thickness: 0.7, color: LINE });

  // Cabecera: logo o nombre
  const logo = await loadLogo(pdf, settings.logoUrl);
  if (logo) {
    const h = 36;
    const w = Math.min((logo.width / logo.height) * h, 220);
    page.drawImage(logo, { x: M, y: y - h, width: w, height: (w / logo.width) * logo.height });
  } else {
    text(settings.storeName.toUpperCase(), M, y - 22, { size: 16, f: bold });
  }
  right(docTitle, M + W, y - 12, { size: 16, f: bold });
  right(isInvoice ? `Nº ${order.invoice_number}` : `Pedido #${order.number}`, M + W, y - 28, { color: GREY });
  if (isInvoice) right(`Fecha de expedición: ${fecha(order.invoiced_at, false)}`, M + W, y - 42, { color: GREY, size: 9 });
  y -= 70;
  if (isInvoice) {
    // Datos del emisor
    y -= 4;
    text(settings.legalName!, M, y, { f: bold });
    text(`NIF: ${settings.taxId}`, M, y - 13, { color: GREY });
    const addr = (settings.fiscalAddress ?? "").split(/\r?\n/).filter(Boolean);
    addr.forEach((l, i) => text(l, M, y - 26 - i * 13, { color: GREY }));
    y -= 26 + addr.length * 13 + 6;
  }
  hr(y);
  y -= 22;

  // Datos
  const a = order.shipping_address ?? {};
  const col2 = M + W / 2;
  text("CLIENTE", M, y, { size: 8, color: GREY });
  text("DETALLES", col2, y, { size: 8, color: GREY });
  y -= 15;
  const left = [a.name, order.email, a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(" "), [a.province, a.country].filter(Boolean).join(", ")].filter(Boolean) as string[];
  const details = [
    ...(isInvoice ? [`Pedido: #${order.number}`] : []),
    `Fecha del pedido: ${fecha(order.created_at)}`,
    `Fecha de pago: ${fecha(order.paid_at)}`,
    `Estado: ${label("order_status", order.status)}`,
    `Pago: ${label("payment_status", order.payment_status)}`,
    ...(order.payment_reference ? [`Referencia: ${order.payment_reference}`] : []),
  ];
  for (let i = 0; i < Math.max(left.length, details.length); i++) {
    if (left[i]) text(left[i], M, y);
    if (details[i]) text(details[i], col2, y);
    y -= 14;
  }
  y -= 16;

  // Líneas
  const cQty = M + W * 0.62, cUnit = M + W * 0.8, cTot = M + W;
  text("ARTÍCULO", M, y, { size: 8, color: GREY });
  right("UDS.", cQty, y, { size: 8, color: GREY });
  right("PRECIO", cUnit, y, { size: 8, color: GREY });
  right("TOTAL", cTot, y, { size: 8, color: GREY });
  y -= 8;
  hr(y);
  y -= 16;
  for (const it of order.order_items) {
    if (y < 160) {
      // Pedido muy largo: página nueva
      page = pdf.addPage([595.28, 841.89]);
      y = page.getHeight() - M;
    }
    text(it.product_name, M, y);
    right(String(it.quantity), cQty, y);
    right(euros(it.unit_price_cents), cUnit, y);
    right(euros(it.total_cents), cTot, y);
    const sub = [it.sku, optionsLabel(it.options)].filter(Boolean).join(" · ");
    if (sub) {
      y -= 12;
      text(sub, M, y, { size: 8, color: GREY });
    }
    y -= 10;
    hr(y);
    y -= 16;
  }

  // Totales
  const rows: [string, string, boolean?][] = [
    ["Subtotal", euros(order.subtotal_cents)],
    ["Envío", order.shipping_cents ? euros(order.shipping_cents) : "Gratis"],
    ...(order.discount_cents ? [["Descuento", `-${euros(order.discount_cents)}`] as [string, string]] : []),
    ["Total", euros(order.total_cents), true],
    [isInvoice ? "IVA (21%) incluido" : "IVA incluido", euros(order.tax_cents)],
  ];
  const lx = M + W * 0.55;
  for (const [k, v, strong] of rows) {
    text(k, lx, y, { f: strong ? bold : font, color: strong ? INK : GREY, size: strong ? 12 : 10 });
    right(v, cTot, y, { f: strong ? bold : font, size: strong ? 12 : 10 });
    y -= strong ? 18 : 15;
  }
  const refunds = (order.refunds ?? []).filter((r) => r.status === "succeeded");
  if (refunds.length) {
    y -= 6;
    for (const r of refunds) {
      text(`Reembolso ${fecha(r.created_at, false)}`, lx, y, { color: GREY });
      right(`-${euros(r.amount_cents)}`, cTot, y);
      y -= 15;
    }
    text("Total cobrado", lx, y, { f: bold });
    right(euros(order.total_cents - order.refunded_cents), cTot, y, { f: bold });
    y -= 15;
  }

  // Pie
  const foot = isInvoice
    ? `Factura simplificada (RD 1619/2012). Precios con IVA incluido. Gracias por tu compra en ${settings.storeName}.`
    : `Gracias por tu compra en ${settings.storeName}. Este documento es un justificante de pago y no sustituye a la factura.`;
  text(foot, M, M, { size: 8, color: GREY });

  return pdf.save();
}
