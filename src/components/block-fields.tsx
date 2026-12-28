import { PhotoInput } from "@/components/photo-input";
import { contentImageUrl, type ContentBlock } from "@/lib/content";

/** Campos comunes de portada y agenda: título, texto, botón y foto. */
export function BlockFields({ block, titleRequired, maxBody }: { block?: ContentBlock; titleRequired?: boolean; maxBody: number }) {
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="label">Título</span>
        <input className="input" name="title" maxLength={120} defaultValue={block?.title ?? ""} required={titleRequired} />
      </label>
      <label className="block">
        <span className="label">Texto</span>
        <textarea className="input" name="body" rows={4} maxLength={maxBody} defaultValue={block?.body ?? ""} />
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Texto del botón (opcional)</span>
          <input className="input" name="button_text" maxLength={40} defaultValue={block?.buttonText ?? ""} placeholder="Ver la tienda" />
        </label>
        <label>
          <span className="label">Enlace del botón</span>
          <input className="input" name="button_href" maxLength={500} defaultValue={block?.buttonHref ?? ""} placeholder="/tienda" />
        </label>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        {block?.imagePath && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={contentImageUrl(block.imagePath)} alt="Foto actual" className="h-28 w-28 bg-mist object-cover" />
        )}
        <div className="min-w-0 flex-1 space-y-3">
          <label className="block">
            <span className="label">{block?.imagePath ? "Cambiar la foto" : "Foto (opcional)"}</span>
            <PhotoInput name="image" />
            <span className="mt-1 block text-xs text-stone-500">PNG, JPG o WEBP. Se convierte a WebP y se reduce sola al subirla.</span>
          </label>
          {block?.imagePath && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="remove_image" /> Quitar la foto
            </label>
          )}
          <label className="block">
            <span className="label">Qué se ve en la foto (para Google y lectores de pantalla)</span>
            <input className="input" name="image_alt" maxLength={200} defaultValue={block?.imageAlt ?? ""} />
          </label>
        </div>
      </div>
    </div>
  );
}
