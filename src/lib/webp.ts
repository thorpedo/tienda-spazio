/** Lado mayor de las fotos subidas: de sobra para verlas a pantalla completa. */
const MAX_SIDE = 2000;
const QUALITY = 0.82;

/** Convierte una foto a WebP en el navegador, reducida a MAX_SIDE. Lanza un error si el archivo no es una imagen. */
export async function toWebp(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file); // respeta el giro de las fotos de móvil
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  // Una WebP que ya cabe se deja igual: volver a comprimirla solo le quita calidad.
  if (file.type === "image/webp" && scale === 1) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", QUALITY));
  if (blob?.type !== "image/webp") {
    // Safari no sabe crear WebP y devuelve PNG: ahí se carga un codificador aparte, solo cuando hace falta.
    const { default: encode } = await import("@jsquash/webp/encode");
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    blob = new Blob([await encode(pixels, { quality: QUALITY * 100 })], { type: "image/webp" });
  }
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, { type: "image/webp" });
}
