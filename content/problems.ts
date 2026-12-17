import type { IconName } from "./icons";

export interface Pain {
  icon: IconName;
  title: string;
  text: string;
  symptom: string;
}

export const PAINS: readonly Pain[] = [
  { icon: "p_diary", title: "Sales in diaries", text: "Enquiries, quotes and follow-ups live in notebooks and inboxes.", symptom: "A hot lead goes cold because nobody followed up." },
  { icon: "p_sheet", title: "Stock in spreadsheets", text: "Several sheets, several versions. Nobody trusts the closing balance.", symptom: "You promise delivery on stock you don’t have." },
  { icon: "p_chat", title: "Approvals in chats", text: "Requests, approvals and bills get lost across calls and messages.", symptom: "The same item is bought twice, or not at all." },
  { icon: "p_clock", title: "No single view for the owner", text: "The day gets pieced together from calls and end-of-day reports.", symptom: "Decisions are made on yesterday’s numbers." },
];

/** Outlined marquee of messy tools. */
export const MESSY_TOOLS: readonly string[] = ["Diaries", "Excel_final_v7.xlsx", "WhatsApp groups", "Phone calls", "Sticky notes", "Email threads", "Paper files"];
