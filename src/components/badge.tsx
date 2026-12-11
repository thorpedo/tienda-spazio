import { label } from "@/lib/format";

const tones: Record<string, string> = {
  // verdes
  active: "bg-emerald-50 text-emerald-800 border-emerald-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  delivered: "bg-emerald-50 text-emerald-800 border-emerald-200",
  succeeded: "bg-emerald-50 text-emerald-800 border-emerald-200",
  resolved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  resellable: "bg-emerald-50 text-emerald-800 border-emerald-200",
  refunded: "bg-stone-100 text-stone-700 border-stone-200",
  // ámbar
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  requested: "bg-amber-50 text-amber-800 border-amber-200",
  open: "bg-amber-50 text-amber-800 border-amber-200",
  unpaid: "bg-amber-50 text-amber-800 border-amber-200",
  partially_refunded: "bg-amber-50 text-amber-800 border-amber-200",
  waiting_customer: "bg-amber-50 text-amber-800 border-amber-200",
  high: "bg-amber-50 text-amber-800 border-amber-200",
  // azules
  processing: "bg-sky-50 text-sky-800 border-sky-200",
  shipped: "bg-sky-50 text-sky-800 border-sky-200",
  approved: "bg-sky-50 text-sky-800 border-sky-200",
  received: "bg-sky-50 text-sky-800 border-sky-200",
  in_progress: "bg-sky-50 text-sky-800 border-sky-200",
  // rojos
  cancelled: "bg-red-50 text-red-800 border-red-200",
  rejected: "bg-red-50 text-red-800 border-red-200",
  failed: "bg-red-50 text-red-800 border-red-200",
  damaged: "bg-red-50 text-red-800 border-red-200",
  urgent: "bg-red-50 text-red-800 border-red-200",
};

export function Badge({ group, value }: { group: string; value: string | null | undefined }) {
  const tone = tones[value ?? ""] ?? "bg-stone-50 text-stone-700 border-stone-200";
  return <span className={`inline-block border px-2 py-0.5 text-xs ${tone}`}>{label(group, value)}</span>;
}
