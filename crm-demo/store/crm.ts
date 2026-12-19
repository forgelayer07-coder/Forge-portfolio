"use client";
/**
 * Application store (adapter around the pure domain). Persists the workspace in localStorage so every visitor has
 * a private copy, keeps an undo stack, and stamps commands with the acting user and the current time.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { blueprintOf } from "@/domain/blueprints";
import { execute, type Outcome, type Recipe } from "@/domain/commands";
import { DEFAULT_ACTOR, generate, rebase } from "@/domain/seed";
import type { CrmData, Id, IndustryId } from "@/domain/types";

interface Snapshot {
  data: CrmData;
  label: string;
}

interface CrmState {
  data: CrmData | null;
  actorId: Id;
  past: Snapshot[];
  dispatch: <I>(recipe: Recipe<I>, input: I) => Outcome;
  undo: () => string | null;
  setup: (industry: IndustryId) => void;
  reset: () => void;
  setActor: (id: Id) => void;
}

export const useCrm = create<CrmState>()(
  persist(
    (set, get) => ({
      data: null,
      actorId: DEFAULT_ACTOR,
      past: [],
      dispatch: (recipe, input) => {
        const { data, actorId } = get();
        if (!data) {
          return { ok: false, problem: { code: "no_workspace", kind: "rule", title: "No workspace", message: "Pick an industry first.", remedy: "Reload the page." } };
        }
        const actor = data.users.find((u) => u.id === actorId) ?? data.users[0];
        const outcome = execute(data, { actor, now: Date.now(), bp: blueprintOf(data.workspace.industry) }, recipe, input);
        if (outcome.ok && outcome.data !== data) {
          const keep = outcome.done.undoable ? [...get().past.slice(-19), { data, label: outcome.done.message }] : get().past;
          set({ data: outcome.data, past: keep });
        }
        return outcome;
      },
      undo: () => {
        const { past, data, actorId } = get();
        const last = past[past.length - 1];
        if (!last || !data) return null;
        // the ledger is append-only: restore the state, then record that an undo happened
        const restored: CrmData = {
          ...last.data,
          workspace: { ...last.data.workspace, seq: { ...last.data.workspace.seq, id: data.workspace.seq.id + 1 } },
          facts: [
            ...last.data.facts,
            { id: `nf${data.workspace.seq.id}`, at: Date.now(), actorId, kind: "undo", entity: "workspace", entityId: "undo", dealId: null, summary: `Undid: ${last.label}` },
          ],
        };
        set({ data: restored, past: past.slice(0, -1) });
        return last.label;
      },
      setup: (industry) => set({ data: generate(industry, Date.now()), past: [], actorId: DEFAULT_ACTOR }),
      reset: () => {
        const d = get().data;
        set({ data: generate(d?.workspace.industry ?? "manufacturing", Date.now()), past: [] });
      },
      setActor: (id) => set({ actorId: id }),
    }),
    {
      name: "forgelayer-crm",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ data: s.data, actorId: s.actorId }),
      // keep a returning visitor's demo current: shift all dates forward by whole days
      merge: (persisted, current) => {
        const p = persisted as Partial<CrmState> | undefined;
        const data = p?.data ? rebase(p.data, Date.now()) : null;
        return { ...current, ...p, data, past: [] };
      },
    },
  ),
);

/** Current workspace data. Only call inside the hydration gate (data is guaranteed there). */
export const useData = () => useCrm((s) => s.data) as CrmData;
export const useActor = () =>
  useCrm((s) => s.data?.users.find((u) => u.id === s.actorId) ?? s.data?.users[0]) as CrmData["users"][number];
export const useBlueprint = () => blueprintOf(useCrm((s) => s.data?.workspace.industry ?? "manufacturing"));
