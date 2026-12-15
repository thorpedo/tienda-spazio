import { processTpvResult } from "@/lib/payments";

/**
 * Notificación online del TPV (Getnet/Redsys). El banco llama aquí por detrás
 * cuando termina cada pago. Solo se fía de la firma: con ella marcamos el
 * pedido como pagado (o devolvemos el dinero si ya no se puede servir).
 */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response("Petición no válida", { status: 400 });
  }
  const merchantParameters = String(form.get("Ds_MerchantParameters") ?? "");
  const signature = String(form.get("Ds_Signature") ?? "");
  const version = form.get("Ds_SignatureVersion");
  if (!merchantParameters || !signature) return new Response("Faltan parámetros", { status: 400 });

  const outcome = await processTpvResult(merchantParameters, signature, version ? String(version) : null, "notification");
  if (outcome === "invalid") return new Response("Firma o pedido no válidos", { status: 400 });
  return new Response("OK", { status: 200 });
}
