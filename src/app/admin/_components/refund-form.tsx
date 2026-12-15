import { EnumSelect } from "@/components/select";
import { centsToInput } from "@/lib/format";
import { createRefund } from "../pedidos/actions";

export function RefundForm({
  orderId,
  returnId,
  returnTo,
  suggestedCents,
}: {
  orderId: string;
  returnId?: string;
  returnTo: string;
  suggestedCents?: number;
}) {
  return (
    <form action={createRefund.bind(null, orderId, returnTo)} className="grid grid-cols-2 gap-2">
      {returnId && <input type="hidden" name="return_id" value={returnId} />}
      <div>
        <span className="label">Importe €</span>
        <input className="input" name="amount" inputMode="decimal" defaultValue={centsToInput(suggestedCents)} required />
      </div>
      <div>
        <span className="label">Método</span>
        <EnumSelect group="refund_method" name="method" defaultValue="original_payment" />
      </div>
      <div className="col-span-2">
        <span className="label">Motivo</span>
        <input className="input" name="reason" />
      </div>
      <div className="col-span-2">
        <span className="label">Referencia (nº de transferencia…; con TPV se rellena sola)</span>
        <input className="input" name="provider_reference" />
      </div>
      <label className="col-span-2 flex items-center gap-2 text-sm">
        <input type="checkbox" name="done" defaultChecked /> Ya está devuelto el dinero
      </label>
      <p className="col-span-2 text-xs text-stone-500">
        Si el pedido se pagó con tarjeta o Bizum y eliges «Mismo medio de pago», el dinero se devuelve al momento por el TPV.
      </p>
      <button className="btn col-span-2">Registrar reembolso</button>
    </form>
  );
}
