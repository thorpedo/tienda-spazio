export function Flash({ ok, error }: { ok?: string | string[]; error?: string | string[] }) {
  if (!ok && !error) return null;
  return (
    <div
      className={`mb-6 border px-4 py-3 text-sm ${
        error ? "border-red-300 bg-red-50 text-red-800" : "border-emerald-300 bg-emerald-50 text-emerald-800"
      }`}
    >
      {String(error ?? ok)}
    </div>
  );
}

export type SP = Promise<Record<string, string | string[] | undefined>>;
