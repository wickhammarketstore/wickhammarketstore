import type { Metadata, Viewport } from "next";
import { Archivo_Black, Bricolage_Grotesque, Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { StoreConfigProvider } from "@/lib/store-config";
import { AuthProvider } from "@/lib/auth";
import { CartProvider } from "@/lib/cart";
import { Chrome } from "@/components/Chrome";
import { MotionRoot } from "@/components/MotionRoot";

// Store name and branding come from the store-config row at runtime; nothing store-specific here.
export const metadata: Metadata = {
  title: "Click & Collect",
  description: "Order online and collect in store.",
};

// Self-hosted at build time (no requests to Google from visitors' browsers).
const serif = Playfair_Display({ subsets: ["latin"], weight: ["600", "700", "800"], style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const display = Archivo_Black({ subsets: ["latin"], weight: "400", variable: "--font-display", display: "swap" });
// Headings on the home, shop and basket pages (switch back to Archivo Black in globals.css: --display).
const heading = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-heading", display: "swap" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#6b1626" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${display.variable} ${heading.variable}`}>
      <body>
        <StoreConfigProvider>
          <AuthProvider>
            <CartProvider>
              <MotionRoot>
                <Chrome>{children}</Chrome>
              </MotionRoot>
            </CartProvider>
          </AuthProvider>
        </StoreConfigProvider>
      </body>
    </html>
  );
}
