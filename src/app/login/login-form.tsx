"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { signIn, signUp } from "./actions";
import { PasswordInput } from "@/components/password-input";
import { PasswordChecklist } from "@/components/password-rules";
import { passwordError } from "@/lib/password";
import { Captcha } from "@/components/captcha";

/**
 * Un mismo formulario para entrar y para crear cuenta. Las reglas de contraseña solo
 * se exigen al crear cuenta (las cuentas antiguas pueden seguir entrando con la suya).
 */
export function LoginForm({ next }: { next: string }) {
  const [password, setPassword] = useState("");
  const [signupError, setSignupError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  return (
    <form className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <PasswordInput
          ref={input}
          id="password"
          name="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (signupError) setSignupError(passwordError(e.target.value));
          }}
          aria-describedby="password-help"
        />
        <div id="password-help">
          {signupError && <p className="mt-2 text-xs text-red-700" role="alert">{signupError}</p>}
          {(password || signupError) && (
            <>
              <p className="mt-2 text-xs text-stone-500">Para crear cuenta, la contraseña necesita:</p>
              <PasswordChecklist value={password} />
            </>
          )}
        </div>
        <p className="mt-2 text-right text-xs">
          <Link href="/recuperar" className="text-stone-500 underline hover:text-ink">¿Olvidaste tu contraseña?</Link>
        </p>
      </div>
      <Captcha />
      <div className="flex gap-3 pt-2">
        <button className="btn flex-1" formAction={signIn}>Entrar</button>
        <button
          className="btn-ghost flex-1"
          formAction={signUp}
          onClick={(e) => {
            const err = passwordError(password);
            if (err && e.currentTarget.form?.checkValidity()) {
              e.preventDefault();
              setSignupError(err);
              input.current?.focus();
            }
          }}
        >
          Crear cuenta
        </button>
      </div>
    </form>
  );
}
