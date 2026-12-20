"use client";
/** UI-only state: toasts, dialogs, command palette, celebration, view mode and a ticking clock. Not part of the workspace. */
import { create } from "zustand";
import type { Id } from "@/domain/types";

export type ToastKind = "ok" | "info" | "rule" | "perm";

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  detail?: string;
  remedy?: string;
  action?: { label: string; run: () => void };
  undo?: boolean;
  duration: number;
}

export type Dialog =
  | { type: "enquiry"; accountId?: Id }
  | { type: "activity"; dealId: Id; mode: "log" | "plan" }
  | { type: "qualify"; dealId: Id }
  | { type: "lost"; dealId: Id }
  | { type: "promise"; dealId: Id }
  | { type: "reassign"; dealId: Id }
  | { type: "shortcuts" }
  | { type: "reset" }
  // operations
  | { type: "buy"; itemIds: Id[] }
  | { type: "receive"; poId: Id }
  | { type: "dispatch"; shipmentId: Id }
  | { type: "deliver"; shipmentId: Id }
  | { type: "payment"; invoiceId: Id | null; soId?: Id }
  | { type: "adjust"; itemId: Id }
  | { type: "decide-adjustment"; adjustmentId: Id }
  | { type: "release-hold"; soId: Id }
  | { type: "cancel-so"; soId: Id }
  | { type: "tally" }
  | null;

/** Operations View (the site model) or Workspace (tables and forms). Same data, one key apart (V). */
export type ViewMode = "ops" | "work";
/** What is selected on the site model: a zone, a station, or a document (SO-2041, WO-3009, SH-2041-1…) */
export type Selection = { kind: "zone" | "station" | "doc"; id: string } | null;

interface UiState {
  toasts: Toast[];
  dialog: Dialog;
  palette: boolean;
  navOpen: boolean;
  burst: { key: number; x: number; y: number } | null;
  /** Shared clock, updated every 30 s (components read time from here, never Date.now() during render) */
  now: number;
  view: ViewMode;
  selection: Selection;
  push: (t: Omit<Toast, "id">) => number;
  dismiss: (id: number) => void;
  open: (d: Dialog) => void;
  close: () => void;
  setPalette: (v: boolean) => void;
  setNav: (v: boolean) => void;
  celebrate: (x?: number, y?: number) => void;
  tick: () => void;
  setView: (v: ViewMode) => void;
  select: (s: Selection) => void;
}

const VIEW_KEY = "forgelayer-view";
/** The visitor's last view, if they chose one (first visits start in Operations View, phones in stills) */
export function savedView(): ViewMode | null {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === "ops" || v === "work" ? v : null;
  } catch {
    return null;
  }
}

let seq = 0;

export const useUi = create<UiState>()((set) => ({
  toasts: [],
  dialog: null,
  palette: false,
  navOpen: false,
  burst: null,
  now: Date.now(),
  view: "ops",
  selection: null,
  push: (t) => {
    const id = ++seq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  open: (dialog) => set({ dialog, palette: false }),
  close: () => set({ dialog: null }),
  setPalette: (palette) => set({ palette }),
  setNav: (navOpen) => set({ navOpen }),
  celebrate: (x, y) =>
    set({
      burst: {
        key: ++seq,
        x: x ?? (typeof window !== "undefined" ? window.innerWidth / 2 : 600),
        y: y ?? (typeof window !== "undefined" ? window.innerHeight / 2 : 400),
      },
    }),
  tick: () => set({ now: Date.now() }),
  setView: (view) => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      // private mode: the choice lasts for this visit
    }
    set({ view });
  },
  select: (selection) => set({ selection }),
}));

export const useNow = () => useUi((s) => s.now);
