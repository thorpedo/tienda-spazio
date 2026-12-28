import Link from "next/link";
import type { ContentBlock } from "@/lib/content";

/** Texto y botón de un bloque de portada o agenda. */
export function BlockText({ block, className, buttonClass }: { block: ContentBlock; className: string; buttonClass: string }) {
  return (
    <>
      {block.body && <p className={`whitespace-pre-line break-words ${className}`}>{block.body}</p>}
      {block.buttonText && block.buttonHref && (
        <Link href={block.buttonHref} className={buttonClass}>{block.buttonText}</Link>
      )}
    </>
  );
}
