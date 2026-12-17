import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

/** 1200×630 share card (WhatsApp/LinkedIn previews): dark ink, lime mark, page title. Default OG font. */
export function ogCard(kicker: string, title: string) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0E1419", color: "#F2F3F0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="none" stroke="#F2F3F0" strokeWidth="2" />
            <path d="M9 13.5 16 9.5l7 4M9 18.5l7 4 7-4" fill="none" stroke="#D6FF5F" strokeWidth="2" strokeLinecap="round" />
            <circle cx="16" cy="16" r="2.2" fill="#D6FF5F" />
          </svg>
          <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>ForgeLayer</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 26, color: "#D6FF5F", textTransform: "uppercase", letterSpacing: 4 }}>{kicker}</div>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2, maxWidth: 1000 }}>{title}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "#A9B4BD" }}>
          <div>Your business, connected.</div>
          <div>Coimbatore · India</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
