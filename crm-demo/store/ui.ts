"use client";
/** UI-only state: toasts, dialogs, command palette, celebration, and a ticking clock. Never persisted. */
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
  | null;

interface UiState {
  toasts: Toast[];
  dialog: Dialog;
  palette: boolean;
  navOpen: boolean;
  burst: { key: number; x: number; y: number } | null;
  /** Shared clock, updated every 30 s (components read time from here, never Date.now() during render) */
  now: number;
  push: (t: Omit<Toast, "id">) => number;
  dismiss: (id: number) => void;
  open: (d: Dialog) => void;
  close: () => void;
  setPalette: (v: boolean) => void;
  setNav: (v: boolean) => void;
  celebrate: (x?: number, y?: number) => void;
  tick: () => void;
}

let seq = 0;

export const useUi = create<UiState>()((set) => ({
  toasts: [],
  dialog: null,
  palette: false,
  navOpen: false,
  burst: null,
  now: Date.now(),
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
}));

export const useNow = () => useUi((s) => s.now);
