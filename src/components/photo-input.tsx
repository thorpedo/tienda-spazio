"use client";

import { MAX_PHOTO_BYTES } from "@/lib/photo-limits";

/** Selector de foto que avisa antes de enviar si pesa demasiado: Vercel corta los envíos de más de 4,5 MB. */
export function PhotoInput({ name }: { name: string }) {
  return (
    <input
      type="file"
      name={name}
      accept="image/png,image/jpeg,image/webp"
      className="max-w-full text-sm"
      onChange={(e) => {
        const input = e.currentTarget;
        const tooBig = (input.files?.[0]?.size ?? 0) > MAX_PHOTO_BYTES;
        input.setCustomValidity(tooBig ? "La foto pasa de 4 MB. Elige una más pequeña." : "");
        input.reportValidity();
      }}
    />
  );
}
