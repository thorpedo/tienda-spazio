import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const sans = Inter({ variable: "--font-sans-base", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Spazio en Blanco", template: "%s · Spazio en Blanco" },
  description: "Tienda online de Spazio en Blanco",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
