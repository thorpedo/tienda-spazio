"use client";

import { useState } from "react";
import { PASSWORD_RULES, passwordError } from "@/lib/password";
import { PasswordInput } from "@/components/password-input";

/** Lista de requisitos que se van marcando según se escribe. */
export function PasswordChecklist({ value }: { value: string }) {
  return (
    <ul className="mt-2 space-y-0.5 text-xs" aria-live="polite">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(value);
        return (
          <li key={r.id} className={ok ? "text-emerald-700" : "text-stone-500"}>
            <span aria-hidden="true">{ok ? "✓" : "·"}</span> {r.label}
            <span className="sr-only">{ok ? " (cumplido)" : " (pendiente)"}</span>
          </li>
        );
      })}
    </ul>
  );
}

type Props = Omit<React.ComponentProps<typeof PasswordInput>, "value" | "onChange" | "defaultValue">;

/**
 * Campo para una contraseña NUEVA: muestra los requisitos y no deja enviar el formulario
 * hasta que se cumplen (el servidor lo vuelve a comprobar).
 */
export function NewPasswordInput(props: Props) {
  const [value, setValue] = useState("");
  return (
    <>
      <PasswordInput
        {...props}
        value={value}
        minLength={8}
        onChange={(e) => {
          setValue(e.target.value);
          e.target.setCustomValidity(passwordError(e.target.value) ?? "");
        }}
        onInvalid={(e) => e.currentTarget.setCustomValidity(passwordError(e.currentTarget.value) ?? "")}
      />
      <PasswordChecklist value={value} />
    </>
  );
}
