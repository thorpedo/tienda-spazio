import { LABELS } from "@/lib/format";

/** <select> con las etiquetas en español de un enum de la base de datos. */
export function EnumSelect({
  group,
  name,
  defaultValue,
  only,
  includeEmpty,
  className = "input",
}: {
  group: string;
  name: string;
  defaultValue?: string | null;
  only?: string[];
  includeEmpty?: string;
  className?: string;
}) {
  const entries = Object.entries(LABELS[group] ?? {}).filter(([k]) => !only || only.includes(k));
  return (
    <select name={name} defaultValue={defaultValue ?? ""} className={className}>
      {includeEmpty !== undefined && <option value="">{includeEmpty}</option>}
      {entries.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  );
}
