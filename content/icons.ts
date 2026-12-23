/** Inline SVG icon bodies (trusted constants, rendered by components/Icon.tsx). vb = viewBox. */
export interface IconDef {
  vb: string;
  body: string;
}

export const ICONS = {
  // solution icons, 44 box (stroke, drawn on with pathLength)
  erp: { vb: "0 0 44 44", body: '<path d="M22 6 38 14 22 22 6 14z"/><path d="m6 22 16 8 16-8"/><path d="m6 30 16 8 16-8"/>' },
  crm: { vb: "0 0 44 44", body: '<circle cx="16" cy="15" r="6"/><path d="M5 36c1-7 5-11 11-11s10 4 11 11"/><path d="M29 11h10M29 18h10M33 25h6"/>' },
  saas: { vb: "0 0 44 44", body: '<path d="M13 31a8 8 0 0 1-.6-16A11 11 0 0 1 33.5 17 7 7 0 0 1 32 31z"/><path d="m18 24 4-4 4 4M22 20v10"/>' },
  code: { vb: "0 0 44 44", body: '<path d="m15 14-8 8 8 8M29 14l8 8-8 8M25 10l-6 24"/>' },
  auto: { vb: "0 0 44 44", body: '<path d="M24 5 11 25h10l-2 14 13-20H22z"/>' },
  ai: { vb: "0 0 44 44", body: '<rect x="12" y="12" width="20" height="20" rx="4"/><path d="M22 17l1.6 3.4L27 22l-3.4 1.6L22 27l-1.6-3.4L17 22l3.4-1.6z"/><path d="M17 12V6M27 12V6M17 38v-6M27 38v-6M12 17H6M12 27H6M38 17h-6M38 27h-6"/>' },
  mobile: { vb: "0 0 44 44", body: '<rect x="12" y="5" width="20" height="34" rx="4"/><path d="M19 10h6M20 34h4M18 22l3 3 6-6"/>' },
  dash: { vb: "0 0 44 44", body: '<rect x="6" y="6" width="32" height="32" rx="3"/><path d="M14 30v-8M22 30V14M30 30v-12"/>' },
  // module icons, 24 box
  m_sales: { vb: "0 0 24 24", body: '<path d="M4 18 10 12l4 4 6-8"/><path d="M15 8h5v5"/>' },
  m_purchase: { vb: "0 0 24 24", body: '<path d="M4 5h2l2 11h10l2-8H7"/><circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/>' },
  m_inventory: { vb: "0 0 24 24", body: '<path d="M3 8 12 3l9 5v9l-9 5-9-5z"/><path d="m3 8 9 5 9-5M12 13v9"/>' },
  m_operations: { vb: "0 0 24 24", body: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M5 19l3-3M16 8l3-3"/>' },
  m_finance: { vb: "0 0 24 24", body: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>' },
  m_analytics: { vb: "0 0 24 24", body: '<path d="M5 20V10M12 20V4M19 20v-7"/>' },
  // problem icons, 40 box
  p_diary: { vb: "0 0 40 40", body: '<path d="M10 6h18a3 3 0 0 1 3 3v25H13a3 3 0 0 1-3-3z"/><path d="M10 31a3 3 0 0 1 3-3h18M16 13h9M16 19h6"/>' },
  p_sheet: { vb: "0 0 40 40", body: '<rect x="5" y="8" width="30" height="24" rx="2"/><path d="M5 16h30M5 24h30M15 8v24M25 8v24"/>' },
  p_chat: { vb: "0 0 40 40", body: '<path d="M8 9h24a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H17l-7 5v-5H8a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3Z"/><path d="M12 17h16M12 22h10"/>' },
  p_clock: { vb: "0 0 40 40", body: '<circle cx="20" cy="20" r="14"/><path d="M20 11v9l6 4"/>' },
  // contact channel icons, 24 box (stroke)
  c_whatsapp: { vb: "0 0 24 24", body: '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Z" fill="none" stroke="currentColor" stroke-width="2"/>' },
  c_phone: { vb: "0 0 24 24", body: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' },
  c_mail: { vb: "0 0 24 24", body: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m3 7 9 6 9-6" fill="none" stroke="currentColor" stroke-width="2"/>' },
  c_calendar: { vb: "0 0 24 24", body: '<rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="2"/>' },
  // WhatsApp glyph (filled), 24 box
  whatsapp: {
    vb: "0 0 24 24",
    body: '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" fill="currentColor"/>',
  },
} satisfies Record<string, IconDef>;

export type IconName = keyof typeof ICONS;
