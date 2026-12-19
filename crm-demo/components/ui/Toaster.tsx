"use client";
/**
 * Notices. Three kinds from the UI plan: ok (with Undo for 6 s), rule (a business rule blocked it: says why and how
 * to fix, with a fix button), perm (permission: says who can). The countdown pauses while hovered or focused.
 */
import { AnimatePresence, motion } from "motion/react";
import { Check, Info, Lock, TriangleExclamationPoint, Undo2, X } from "lucide-react";
import { useCrm } from "@/store/crm";
import { useUi, type Toast } from "@/store/ui";
import { cn } from "@/lib/cn";
import { springSoft } from "@/lib/motion";

const ICON = {
  ok: { icon: Check, cls: "bg-brand text-on-brand" },
  info: { icon: Info, cls: "bg-info-soft text-info" },
  rule: { icon: TriangleExclamationPoint, cls: "bg-warn-soft text-warn" },
  perm: { icon: Lock, cls: "bg-violet-soft text-violet" },
} as const;

function ToastCard({ t }: { t: Toast }) {
  const dismiss = useUi((s) => s.dismiss);
  const { icon: Icon, cls } = ICON[t.kind];
  const problem = t.kind === "rule" || t.kind === "perm";
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: springSoft }}
      exit={{ opacity: 0, x: 24, transition: { duration: 0.16 } }}
      className={cn(
        "toast pointer-events-auto relative w-full overflow-hidden rounded-2xl border bg-surface shadow-pop",
        problem ? (t.kind === "rule" ? "border-warn/35" : "border-violet/35") : "border-line",
      )}
      role={problem ? "alert" : "status"}
    >
      <div className="flex gap-3 p-3.5 pr-10">
        <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full [&_svg]:size-4", cls)}>
          <Icon strokeWidth={2.4} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] leading-snug font-semibold text-ink">{t.title}</p>
          {t.detail && <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{t.detail}</p>}
          {t.remedy && (
            <p className="mt-1.5 text-[12.5px] leading-snug text-ink-2">
              <span className="font-semibold">Fix: </span>
              {t.remedy}
            </p>
          )}
          {(t.action || t.undo) && (
            <div className="mt-2.5 flex gap-2">
              {t.action && (
                <button
                  onClick={() => {
                    t.action!.run();
                    dismiss(t.id);
                  }}
                  className="h-7 rounded-lg bg-ink px-2.5 text-[12px] font-medium text-surface transition hover:opacity-90 active:scale-[.97]"
                >
                  {t.action.label}
                </button>
              )}
              {t.undo && (
                <button
                  onClick={() => {
                    const label = useCrm.getState().undo();
                    dismiss(t.id);
                    if (label) useUi.getState().push({ kind: "info", title: "Undone", detail: label, duration: 3000 });
                  }}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line-2 bg-surface px-2.5 text-[12px] font-medium text-ink transition hover:bg-surface-2 active:scale-[.97]"
                >
                  <Undo2 className="size-3.5" /> Undo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="absolute top-2.5 right-2.5 grid size-6 place-items-center rounded-md text-faint transition hover:bg-surface-3 hover:text-ink">
        <X className="size-3.5" />
      </button>
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-surface-3">
        <div
          className={cn("toast-bar h-full", t.kind === "ok" ? "bg-[var(--viz-1)]" : t.kind === "rule" ? "bg-warn" : t.kind === "perm" ? "bg-violet" : "bg-info")}
          style={{ ["--d" as string]: `${t.duration}ms` }}
          onAnimationEnd={() => dismiss(t.id)}
        />
      </div>
    </motion.li>
  );
}

export function Toaster() {
  const toasts = useUi((s) => s.toasts);
  return (
    <ol className="pointer-events-none fixed right-3 bottom-[76px] left-3 z-[80] flex flex-col items-end gap-2 sm:bottom-5 sm:left-auto sm:w-[380px]" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <ToastCard key={t.id} t={t} />
        ))}
      </AnimatePresence>
    </ol>
  );
}
