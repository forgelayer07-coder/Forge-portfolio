"use client";
/** Drawer (side panel) and Modal, on Radix Dialog for focus trapping / Esc / aria, animated with springs. */
import * as D from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { springSoft } from "@/lib/motion";
import { Button } from "./Button";

const backdrop = "fixed inset-0 z-40 bg-[rgb(10_15_20/.32)] backdrop-blur-[3px]";

export function Drawer({
  open,
  onClose,
  label,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <D.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div className={backdrop} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} />
            </D.Overlay>
            <D.Content asChild forceMount aria-describedby={undefined}>
              <motion.aside
                className={cn(
                  "fixed inset-y-0 right-0 z-50 flex w-full flex-col overflow-hidden bg-surface shadow-pop outline-none sm:inset-y-2 sm:right-2 sm:rounded-2xl sm:border sm:border-line",
                  wide ? "sm:w-[680px]" : "sm:w-[560px]",
                )}
                initial={{ x: 56, opacity: 0 }}
                animate={{ x: 0, opacity: 1, transition: springSoft }}
                exit={{ x: 40, opacity: 0, transition: { duration: 0.16 } }}
              >
                <D.Title className="sr-only">{label}</D.Title>
                {children}
              </motion.aside>
            </D.Content>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}

export function Modal({
  open,
  onClose,
  title,
  sub,
  children,
  footer,
  size = "md",
  icon,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  sub?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
}) {
  const w = { sm: "max-w-[420px]", md: "max-w-[540px]", lg: "max-w-[720px]" }[size];
  return (
    <D.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div className={backdrop} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} />
            </D.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 grid place-items-end sm:place-items-center sm:p-6">
              <D.Content asChild forceMount aria-describedby={undefined}>
                <motion.div
                  className={cn(
                    "pointer-events-auto flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-pop outline-none sm:rounded-2xl",
                    w,
                  )}
                  initial={{ opacity: 0, y: 16, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1, transition: springSoft }}
                  exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.14 } }}
                >
                  <div className="flex items-start gap-3 border-b border-line px-5 py-4">
                    {icon && <div className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent [&_svg]:size-[18px]">{icon}</div>}
                    <div className="min-w-0 flex-1">
                      <D.Title className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</D.Title>
                      {sub && <p className="mt-0.5 text-[12.5px] text-muted">{sub}</p>}
                    </div>
                    <D.Close asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="Close">
                        <X />
                      </Button>
                    </D.Close>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
                  {footer && <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
                </motion.div>
              </D.Content>
            </div>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}
