"use client";
import { useCallback, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createQuote, type Outcome, type Recipe } from "@/domain/commands";
import { advanceShipment, completeStage, packShipment, startWorkOrder } from "@/domain/erp/commands";
import type { Problem, UiIntent } from "@/domain/policy";
import type { Id } from "@/domain/types";
import { useCrm } from "@/store/crm";
import { useUi } from "@/store/ui";
import { readTheme, subscribeTheme, type Theme } from "./theme";

const noop = () => () => {};
/** false during server render and hydration, true after: gate anything that reads localStorage data. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

export const useTheme = (): Theme => useSyncExternalStore(subscribeTheme, readTheme, () => "light");

/** The URL-synced side panels: ?deal=, ?account=, and for operations ?open=<document number> and ?item=<item code>. */
const DRAWER_KEYS = ["deal", "account", "open", "item"] as const;
type DrawerKey = (typeof DRAWER_KEYS)[number];

/** Open / close the URL-synced drawers from anywhere. */
export function useNav() {
  const router = useRouter();
  const pathname = usePathname();
  const withParam = useCallback(
    (key: DrawerKey, id: string) => {
      const p = new URLSearchParams(window.location.search);
      for (const k of DRAWER_KEYS) p.delete(k);
      p.set(key, id);
      router.push(`${pathname}?${p.toString()}`, { scroll: false });
    },
    [router, pathname],
  );
  const openDeal = useCallback((id: Id) => withParam("deal", id), [withParam]);
  const openAccount = useCallback((id: Id) => withParam("account", id), [withParam]);
  /** Any operations document by its number: SO-2041, WO-3009, PO-4012, SH-2041-1, INV/26-27/0145, QC-6004 */
  const openDoc = useCallback((number: string) => withParam("open", number), [withParam]);
  const openItem = useCallback((code: string) => withParam("item", code), [withParam]);
  const closeDrawer = useCallback(() => {
    const p = new URLSearchParams(window.location.search);
    for (const k of DRAWER_KEYS) p.delete(k);
    const qs = p.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [router, pathname]);
  const openQuote = useCallback((id: Id) => router.push(`/quotes/editor/?id=${id}`), [router]);
  return { openDeal, openAccount, openDoc, openItem, closeDrawer, openQuote, router };
}

/** Number of an operations document by id (intents carry ids; the URL carries numbers people can read and share) */
function docNumber(kind: "so" | "wo" | "po" | "shipment" | "invoice" | "qc", id: Id): string | null {
  const e = useCrm.getState().data?.erp;
  if (!e) return null;
  const list = { so: e.salesOrders, wo: e.workOrders, po: e.purchaseOrders, shipment: e.shipments, invoice: e.invoices, qc: e.inspections }[kind];
  return list.find((x) => x.id === id)?.number ?? null;
}

/** Toast feedback for a command outcome: ok (with Undo and a follow-on link), or the rule/permission notice with its fix. */
function feedback(o: Outcome, run: (i: UiIntent) => void, origin?: { x: number; y: number }) {
  const ui = useUi.getState();
  if (o.ok) {
    const d = o.done;
    const link = d.link;
    if (!d.silent) {
      ui.push({
        kind: "ok", title: d.message, detail: d.detail, undo: d.undoable, duration: d.undoable || link ? 7000 : 4500,
        action: link ? { label: link.label, run: () => run(link.intent) } : undefined,
      });
    }
    if (d.notice) ui.push(problemToast(d.notice, run));
    if (d.celebrate) ui.celebrate(origin?.x, origin?.y);
  } else {
    ui.push(problemToast(o.problem, run));
  }
  return o;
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

/** Execute a UI intent (the fix button on a rule notice, palette actions, Today's buttons...). */
export function useIntent() {
  const { openDeal, openQuote, openDoc, openItem } = useNav();
  return useCallback(
    function run(intent: UiIntent): void {
      const ui = useUi.getState();
      const doc = (kind: Parameters<typeof docNumber>[0], id: Id) => {
        const n = docNumber(kind, id);
        if (n) openDoc(n);
      };
      const exec = <I,>(recipe: Recipe<I>, input: I) => feedback(useCrm.getState().dispatch(recipe, input), run);
      switch (intent.type) {
        case "open-so":
          return doc("so", intent.soId);
        case "open-wo":
          return doc("wo", intent.woId);
        case "open-po":
          return doc("po", intent.poId);
        case "open-shipment":
          return doc("shipment", intent.shipmentId);
        case "open-invoice":
          return doc("invoice", intent.invoiceId);
        case "inspect":
          return doc("qc", intent.inspectionId);
        case "open-item": {
          const code = useCrm.getState().data?.erp?.items.find((i) => i.id === intent.itemId)?.code;
          if (code) openItem(code);
          return;
        }
        case "receive":
          return ui.open({ type: "receive", poId: intent.poId });
        case "buy":
          return ui.open({ type: "buy", itemIds: intent.itemIds });
        case "release-hold":
          return ui.open({ type: "release-hold", soId: intent.soId });
        case "record-payment":
          return ui.open({ type: "payment", invoiceId: intent.invoiceId });
        case "dispatch":
          return ui.open({ type: "dispatch", shipmentId: intent.shipmentId });
        case "deliver":
          return ui.open({ type: "deliver", shipmentId: intent.shipmentId });
        case "decide-adjustment":
          return ui.open({ type: "decide-adjustment", adjustmentId: intent.adjustmentId });
        case "export-tally":
          return ui.open({ type: "tally" });
        case "start-wo":
          exec(startWorkOrder, { woId: intent.woId });
          return;
        case "record-stage":
          exec(completeStage, { woId: intent.woId });
          return;
        case "pack":
          exec(packShipment, { soId: intent.soId });
          return;
        case "advance-shipment":
          exec(advanceShipment, { shipmentId: intent.shipmentId });
          return;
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
    [openDeal, openQuote, openDoc, openItem],
  );
}

/** Run a domain command and give feedback: toast, undo, follow-on link, rule notice with fix, celebration. */
export function useAct() {
  const run = useIntent();
  return useCallback(
    <I,>(recipe: Recipe<I>, input: I, origin?: { x: number; y: number }) => feedback(useCrm.getState().dispatch(recipe, input), run, origin),
    [run],
  );
}

/** Keyboard shortcut helper: ignores keys typed into fields. */
export function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}
