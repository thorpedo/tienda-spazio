"use client";

import { useEffect, useRef } from "react";

/** Formulario que se envía solo a la página de pago del banco. */
export function AutoSubmit({ action, fields }: { action: string; fields: Record<string, string> }) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    ref.current?.submit();
  }, []);
  return (
    <form ref={ref} action={action} method="post">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button className="btn py-3">Ir a la página de pago</button>
    </form>
  );
}
