import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { site } from "@/content/site";
import { TIER_SCRIPT } from "@/lib/tier";
import { StageMount } from "@/components/three/StageMount";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { ScrollFx } from "@/components/motion/ScrollFx";
import { ScrollProgress } from "@/components/layout/ScrollProgress";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { WhatsAppFab } from "@/components/layout/WhatsAppFab";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} · ${site.tagline}`, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  openGraph: { type: "website", siteName: site.name, locale: "en_IN" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: "#0E1419",
  colorScheme: "dark",
};

/**
 * Order inside <body> matters:
 *  1. StageMount: the ONE shared WebGL canvas (fixed, z-index 0, Full tier only). It must be the first
 *     child so every later positioned element (overlays, nav, board) paints above it.
 *  2. Skip link, scroll progress, SVG gradient defs, then the motion provider with nav / page / footer.
 */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${grotesk.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets html.js + html[data-t] (full | lite | calm) before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: TIER_SCRIPT }} />
      </head>
      <body>
        <StageMount />
        <a className="skip" href="#main">
          Skip to content
        </a>
        <ScrollProgress />
        <svg className="defs" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#6E7C87" />
              <stop offset=".55" stopColor="#3C4954" />
              <stop offset="1" stopColor="#26313A" />
            </linearGradient>
            <linearGradient id="steelEdge" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2E3A44" />
              <stop offset="1" stopColor="#141C22" />
            </linearGradient>
          </defs>
        </svg>
        <MotionProvider>
          <Nav />
          {children}
          <Footer />
          <WhatsAppFab />
          <ScrollFx />
        </MotionProvider>
      </body>
    </html>
  );
}
