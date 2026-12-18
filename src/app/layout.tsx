import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { SITE_URL, STORE_DESCRIPTION } from "@/lib/seo";

const sans = Inter({ variable: "--font-sans-base", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Spazio en Blanco", template: "%s · Spazio en Blanco" },
  description: STORE_DESCRIPTION,
  // Con esto las URLs de Open Graph y canónicas salen siempre con el dominio principal,
  // aunque la web también responda en tienda-spazio.vercel.app.
  metadataBase: new URL(SITE_URL),
  applicationName: "Spazio en Blanco",
  openGraph: { type: "website", siteName: "Spazio en Blanco", locale: "es_ES", description: STORE_DESCRIPTION },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
