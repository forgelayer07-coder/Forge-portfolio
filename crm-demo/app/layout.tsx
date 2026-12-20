import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/shell/AppShell";
import { THEME_SCRIPT } from "@/lib/theme";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "ForgeLayer · Live demo (CRM + ERP)", template: "%s · ForgeLayer demo" },
  description:
    "Interactive demo of ForgeLayer: CRM (enquiries, pipeline, GST quotations, approvals) and ERP (orders, stores, purchase, shop floor, quality, dispatch, billing), with a live site model. Fictional data that runs in your browser.",
  applicationName: "ForgeLayer",
  // a demo with fictional data: the website is what should rank
  robots: { index: false, follow: true },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f4f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1116" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${grotesk.variable}`} suppressHydrationWarning>
      <head>
        {/* applies the saved theme before first paint, so dark mode never flashes light */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
