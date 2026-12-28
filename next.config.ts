import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : "*.supabase.co";

// Página de pago del banco (Redsys, real y pruebas; mismas URLs que src/lib/redsys.ts).
// Sin ellas en form-action el navegador bloquea el envío del formulario de /pago/[id].
const tpvOrigins = "https://sis.redsys.es https://sis-t.redsys.es:25443";

// Cabeceras de seguridad para todas las páginas (anti-clickjacking, MIME sniffing, referrer).
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: `frame-ancestors 'none'; base-uri 'self'; form-action 'self' ${tpvOrigins}; object-src 'none'` },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
];

const nextConfig: NextConfig = {
  // El catálogo estaba en la portada: los enlaces antiguos a una categoría siguen funcionando.
  async redirects() {
    return [{ source: "/", has: [{ type: "query", key: "categoria" }], destination: "/tienda", permanent: true }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Tienda y backoffice dependen de la sesión de Supabase en cada petición,
  // así que renderizamos de forma dinámica (modelo clásico, sin Cache Components).
  cacheComponents: false,
  partialPrefetching: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }],
  },
  experimental: {
    serverActions: { bodySizeLimit: "10mb" }, // subida de imágenes de producto
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
