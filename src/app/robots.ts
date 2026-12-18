import type { MetadataRoute } from "next";
import { LEGAL } from "@/lib/legal";

const BASE_URL = `https://${LEGAL.website}`;

/** /robots.txt: deja rastrear la tienda y aparta el panel, la cuenta, el carrito y el acceso. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/cuenta",
        "/carrito",
        "/pedido-confirmado",
        "/pago",
        "/login",
        "/recuperar",
        "/nueva-contrasena",
        "/auth",
      ],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
