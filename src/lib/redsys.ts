import "server-only";
import { createCipheriv, createHmac, timingSafeEqual } from "node:crypto";

/**
 * TPV virtual de Getnet by Santander. En España funciona sobre la plataforma
 * Redsys: redirección a su página de pago, firma HMAC_SHA256_V1 y
 * notificación online firmada. Las credenciales NO se guardan en la base de
 * datos, solo en variables de entorno:
 *
 *   Modo real:    GETNET_MERCHANT_CODE, GETNET_TERMINAL, GETNET_SECRET_KEY
 *   Modo pruebas: GETNET_TEST_MERCHANT_CODE, GETNET_TEST_TERMINAL, GETNET_TEST_SECRET_KEY
 *                 (si faltan, se usa el comercio de pruebas público de Redsys)
 */

export type TpvConfig = {
  test: boolean;
  merchantCode: string;
  terminal: string;
  secretKey: string;
  /** true si es el comercio de pruebas público de Redsys (no el tuyo) */
  publicSandbox: boolean;
  urls: { redirect: string; rest: string };
};

// Comercio de pruebas que Redsys publica en su documentación (no cobra nada real).
const PUBLIC_SANDBOX = { merchantCode: "999008881", terminal: "1", secretKey: "sq7HjrUOBfKmC576ILgskD5srU870gJ7" };

const URLS = {
  test: {
    redirect: "https://sis-t.redsys.es:25443/sis/realizarPago",
    rest: "https://sis-t.redsys.es:25443/sis/rest/trataPeticionREST",
  },
  live: {
    redirect: "https://sis.redsys.es/sis/realizarPago",
    rest: "https://sis.redsys.es/sis/rest/trataPeticionREST",
  },
};

const env = (name: string) => process.env[name]?.trim() || "";

/** Configuración del TPV para el modo pedido, o null si faltan las credenciales reales. */
export function tpvConfig(test: boolean): TpvConfig | null {
  if (test) {
    const own = {
      merchantCode: env("GETNET_TEST_MERCHANT_CODE"),
      terminal: env("GETNET_TEST_TERMINAL"),
      secretKey: env("GETNET_TEST_SECRET_KEY"),
    };
    const usePublic = !(own.merchantCode && own.terminal && own.secretKey);
    return { test: true, ...(usePublic ? PUBLIC_SANDBOX : own), publicSandbox: usePublic, urls: URLS.test };
  }
  const live = {
    merchantCode: env("GETNET_MERCHANT_CODE"),
    terminal: env("GETNET_TERMINAL"),
    secretKey: env("GETNET_SECRET_KEY"),
  };
  if (!live.merchantCode || !live.terminal || !live.secretKey) return null;
  return { test: false, ...live, publicSandbox: false, urls: URLS.live };
}

// ---------------------------------------------------------------------
// Firma HMAC_SHA256_V1
// ---------------------------------------------------------------------
export const SIGNATURE_VERSION = "HMAC_SHA256_V1";

/** Clave por operación: el nº de pedido cifrado con 3DES (IV a ceros, relleno con ceros). */
function orderKey(secretKey: string, order: string) {
  const key = Buffer.from(secretKey, "base64");
  const msg = Buffer.from(order, "utf8");
  const padded = Buffer.concat([msg, Buffer.alloc((8 - (msg.length % 8)) % 8, 0)]);
  const cipher = createCipheriv("des-ede3-cbc", key, Buffer.alloc(8, 0));
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(padded), cipher.final()]);
}

export function sign(secretKey: string, order: string, merchantParameters: string) {
  return createHmac("sha256", orderKey(secretKey, order)).update(merchantParameters).digest("base64");
}

/** Redsys devuelve la firma en base64 «URL safe»: comparamos normalizando. */
function sameSignature(a: string, b: string) {
  const norm = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const x = norm(a);
  const y = norm(b);
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

export function encodeParams(params: Record<string, string>) {
  return Buffer.from(JSON.stringify(params), "utf8").toString("base64");
}

/** Decodifica Ds_MerchantParameters (base64 normal o URL safe) a un objeto con claves en minúsculas. */
export function decodeParams(merchantParameters: string): Record<string, string> {
  const json = JSON.parse(Buffer.from(merchantParameters, "base64").toString("utf8")) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(json)) {
    const s = v == null ? "" : String(v);
    let value = s;
    try {
      value = decodeURIComponent(s.replace(/\+/g, " "));
    } catch {
      // valor sin codificar: se deja tal cual
    }
    out[k.toLowerCase()] = value;
  }
  return out;
}

/** Nº de pedido del TPV que viene dentro de los parámetros (sin comprobar la firma todavía). */
export function peekOrder(merchantParameters: string) {
  try {
    const p = decodeParams(merchantParameters);
    return p.ds_order || p.ds_merchant_order || null;
  } catch {
    return null;
  }
}

/** Comprueba la firma de una notificación o respuesta y devuelve sus parámetros. */
export function verify(config: TpvConfig, merchantParameters: string, signature: string, version?: string | null) {
  if (version && version !== SIGNATURE_VERSION) return null;
  let params: Record<string, string>;
  try {
    params = decodeParams(merchantParameters);
  } catch {
    return null;
  }
  const order = params.ds_order || params.ds_merchant_order;
  if (!order) return null;
  if (!sameSignature(sign(config.secretKey, order, merchantParameters), signature)) return null;
  return params;
}

/** 0000–0099: autorizada. 0900: devolución aceptada. 0400: anulación aceptada. */
export function isAuthorized(responseCode: string | undefined) {
  const n = Number.parseInt(responseCode ?? "", 10);
  return Number.isFinite(n) && n >= 0 && n <= 99;
}

// ---------------------------------------------------------------------
// Formulario de redirección a la página de pago
// ---------------------------------------------------------------------
export type PaymentRequest = {
  tpvOrder: string;
  amountCents: number;
  method: "card" | "bizum";
  description: string;
  merchantName: string;
  notifyUrl: string;
  okUrl: string;
  koUrl: string;
};

export function redirectForm(config: TpvConfig, req: PaymentRequest) {
  const params: Record<string, string> = {
    DS_MERCHANT_AMOUNT: String(req.amountCents),
    DS_MERCHANT_ORDER: req.tpvOrder,
    DS_MERCHANT_MERCHANTCODE: config.merchantCode,
    DS_MERCHANT_CURRENCY: "978", // euros
    DS_MERCHANT_TRANSACTIONTYPE: "0", // autorización (cobro)
    DS_MERCHANT_TERMINAL: config.terminal,
    DS_MERCHANT_MERCHANTURL: req.notifyUrl,
    DS_MERCHANT_URLOK: req.okUrl,
    DS_MERCHANT_URLKO: req.koUrl,
    DS_MERCHANT_CONSUMERLANGUAGE: "001", // castellano
    DS_MERCHANT_PRODUCTDESCRIPTION: req.description.slice(0, 125),
    DS_MERCHANT_MERCHANTNAME: req.merchantName.slice(0, 25),
    DS_MERCHANT_PAYMETHODS: req.method === "bizum" ? "z" : "C",
  };
  const merchantParameters = encodeParams(params);
  return {
    action: config.urls.redirect,
    fields: {
      Ds_SignatureVersion: SIGNATURE_VERSION,
      Ds_MerchantParameters: merchantParameters,
      Ds_Signature: sign(config.secretKey, req.tpvOrder, merchantParameters),
    },
  };
}

// ---------------------------------------------------------------------
// Devoluciones (REST, operación tipo 3)
// ---------------------------------------------------------------------
export type RefundResult = { ok: true; responseCode: string } | { ok: false; error: string };

export async function refund(config: TpvConfig, tpvOrder: string, amountCents: number): Promise<RefundResult> {
  const merchantParameters = encodeParams({
    DS_MERCHANT_AMOUNT: String(amountCents),
    DS_MERCHANT_ORDER: tpvOrder,
    DS_MERCHANT_MERCHANTCODE: config.merchantCode,
    DS_MERCHANT_CURRENCY: "978",
    DS_MERCHANT_TRANSACTIONTYPE: "3", // devolución
    DS_MERCHANT_TERMINAL: config.terminal,
  });
  let body: Record<string, string>;
  try {
    const res = await fetch(config.urls.rest, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        Ds_SignatureVersion: SIGNATURE_VERSION,
        Ds_MerchantParameters: merchantParameters,
        Ds_Signature: sign(config.secretKey, tpvOrder, merchantParameters),
      }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    body = await res.json();
  } catch {
    return { ok: false, error: "El TPV no respondió" };
  }
  if (body.errorCode) return { ok: false, error: `El TPV rechazó la devolución (${body.errorCode})` };
  const params = verify(config, body.Ds_MerchantParameters ?? "", body.Ds_Signature ?? "", body.Ds_SignatureVersion);
  if (!params) return { ok: false, error: "Respuesta del TPV con firma no válida" };
  if (params.ds_response !== "0900") return { ok: false, error: `El TPV denegó la devolución (código ${params.ds_response})` };
  return { ok: true, responseCode: params.ds_response };
}
