"use client";
import { useCallback, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createQuote, type Recipe } from "@/domain/commands";
import type { Problem, UiIntent } from "@/domain/policy";
import type { Id } from "@/domain/types";
import { useCrm } from "@/store/crm";
import { useUi } from "@/store/ui";
import { readTheme, subscribeTheme, type Theme } from "./theme";

const noop = () => () => {};
/** false during server render and hydration, true after: gate anything that reads localStorage data. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

export const useTheme = (): Theme => useSyncExternalStore(subscribeTheme, readTheme, () => "light");

/** Open / close the URL-synced drawers (?deal=, ?account=) from anywhere. */
export function useNav() {
  const router = useRouter();
  const pathname = usePathname();
  const withParam = useCallback(
    (key: "deal" | "account", id: Id) => {
      const p = new URLSearchParams(window.location.search);
      p.delete("deal");
      p.delete("account");
      p.set(key, id);
      router.push(`${pathname}?${p.toString()}`, { scroll: false });
    },
    [router, pathname],
  );
  const openDeal = useCallback((id: Id) => withParam("deal", id), [withParam]);
  const openAccount = useCallback((id: Id) => withParam("account", id), [withParam]);
  const closeDrawer = useCallback(() => {
    const p = new URLSearchParams(window.location.search);
    p.delete("deal");
    p.delete("account");
    const qs = p.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [router, pathname]);
  const openQuote = useCallback((id: Id) => router.push(`/quotes/editor/?id=${id}`), [router]);
  return { openDeal, openAccount, closeDrawer, openQuote, router };
}

/** Turn a Problem into a toast with its remedy button. */
function problemToast(p: Problem, run?: (i: UiIntent) => void) {
  return {
    kind: p.kind,
    title: p.title,
    detail: p.message,
    remedy: p.remedy,
    action: p.action && run ? { label: p.action.label, run: () => run(p.action!.intent) } : undefined,
    duration: 9000,
  } as const;
}

/** Execute a UI intent (the fix button on a rule notice, palette actions...). */
export function useIntent() {
  const { openDeal, openQuote } = useNav();
  return useCallback(
    (intent: UiIntent) => {
      const ui = useUi.getState();
      switch (intent.type) {
        case "qualify":
          ui.open({ type: "qualify", dealId: intent.dealId });
          break;
        case "log-activity":
          ui.open({ type: "activity", dealId: intent.dealId, mode: "log" });
          break;
        case "lost-reason":
          ui.open({ type: "lost", dealId: intent.dealId });
          break;
        case "open-deal":
          openDeal(intent.dealId);
          break;
        case "open-quote":
          openQuote(intent.quoteId);
          break;
        case "new-quote": {
          const o = useCrm.getState().dispatch(createQuote, { dealId: intent.dealId });
          if (o.ok) {
            if (!o.done.silent) ui.push({ kind: "ok", title: o.done.message, detail: o.done.detail, duration: 4000 });
            openQuote(o.done.id!);
          } else ui.push(problemToast(o.problem));
          break;
        }
        case "switch-user": {
          useCrm.getState().setActor(intent.userId);
          const u = useCrm.getState().data?.users.find((x) => x.id === intent.userId);
          ui.push({ kind: "info", title: `Now acting as ${u?.first}`, detail: `You see what a ${u?.title.toLowerCase()} sees, with their permissions.`, duration: 4500 });
          break;
        }
      }
    },
    [openDeal, openQuote],
  );
}

/** Run a domain command and give feedback: toast, undo, rule notice with fix, celebration. */
export function useAct() {
  const run = useIntent();
  return useCallback(
    <I,>(recipe: Recipe<I>, input: I, origin?: { x: number; y: number }) => {
      const o = useCrm.getState().dispatch(recipe, input);
      const ui = useUi.getState();
      if (o.ok) {
        const d = o.done;
        if (!d.silent) ui.push({ kind: "ok", title: d.message, detail: d.detail, undo: d.undoable, duration: d.undoable ? 6000 : 4500 });
        if (d.notice) ui.push(problemToast(d.notice, run));
        if (d.celebrate) ui.celebrate(origin?.x, origin?.y);
      } else {
        ui.push(problemToast(o.problem, run));
      }
      return o;
    },
    [run],
  );
}

/** Keyboard shortcut helper: ignores keys typed into fields. */
export function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}
