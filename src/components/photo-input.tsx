"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_PHOTO_BYTES } from "@/lib/photo-limits";
import { toWebp } from "@/lib/webp";

/**
 * Selector de fotos que las convierte a WebP antes de enviarlas. Mientras convierte, o si algo
 * falla, el campo queda como no válido y el navegador no deja enviar el formulario.
 */
export function PhotoInput({ name, multiple }: { name: string; multiple?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const turn = useRef(0); // si se elige otra foto a mitad de conversión, la anterior se descarta
  const [status, setStatus] = useState("");

  useEffect(() => {
    const form = input.current?.form;
    const clear = () => {
      turn.current++;
      input.current?.setCustomValidity("");
      setStatus("");
    };
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  async function convert(el: HTMLInputElement) {
    const mine = ++turn.current;
    const files = [...(el.files ?? [])];
    el.setCustomValidity(files.length ? "Espera un momento: se está preparando la foto." : "");
    setStatus(files.length ? "Preparando…" : "");
    if (!files.length) return;

    const out = new DataTransfer();
    let error = "";
    for (const file of files) {
      try {
        out.items.add(await toWebp(file));
      } catch {
        error = `No se puede leer ${file.name}. Usa PNG, JPG o WEBP.`;
      }
      if (mine !== turn.current) return;
      if (error) break;
    }
    // El límite es del envío completo, no de cada foto.
    const bytes = [...out.files].reduce((sum, f) => sum + f.size, 0);
    if (!error && bytes > MAX_PHOTO_BYTES) error = multiple ? "Son demasiadas fotos a la vez. Súbelas en varias tandas." : "La foto pesa demasiado. Elige otra más pequeña.";
    if (!error) el.files = out.files;
    el.setCustomValidity(error);
    setStatus(error || `Lista en WebP: ${Math.max(1, Math.round(bytes / 1024))} KB`);
  }

  return (
    <span className="block">
      <input
        ref={input}
        type="file"
        name={name}
        multiple={multiple}
        accept="image/png,image/jpeg,image/webp"
        className="max-w-full text-sm"
        onChange={(e) => void convert(e.currentTarget)}
      />
      <span role="status" className="block text-xs text-stone-500">{status}</span>
    </span>
  );
}
