"use client";
/** Small shared pieces: segmented control, number roll, skeleton, empty state, info tip, meter. */
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { Info } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { inr, num } from "@/domain/money";
import { cn } from "@/lib/cn";
import { spring } from "@/lib/motion";
import { Tip } from "./Menu";

export function Segmented<T extends string>({
  id,
  value,
  onChange,
  options,
  className,
}: {
  id: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("inline-flex items-center rounded-[10px] border border-line bg-surface-3 p-0.5", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors [&_svg]:size-3.5",
              on ? "text-ink" : "text-muted hover:text-ink",
            )}
          >
            {on && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-lg bg-surface shadow-[0_1px_2px_rgb(15_23_32/.1),0_0_0_1px_var(--line)]" transition={spring} />}
            <span className="relative inline-flex items-center gap-1.5">
              {o.label}
              {o.count !== undefined && <span className={cn("num text-[11.5px]", on ? "text-muted" : "text-faint")}>{o.count}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Underlined tabs with a sliding indicator */
export function Tabs<T extends string>({
  id,
  value,
  onChange,
  options,
}: {
  id: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
}) {
  return (
    <div role="tablist" className="flex gap-5 border-b border-line">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn("relative -mb-px inline-flex h-10 items-center gap-1.5 text-[13px] font-medium transition-colors", on ? "text-ink" : "text-muted hover:text-ink")}
          >
            {o.label}
            {o.count !== undefined && <span className="num rounded-full bg-surface-3 px-1.5 text-[11px] text-muted">{o.count}</span>}
            {on && <motion.span layoutId={`tab-${id}`} className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-ink" transition={spring} />}
          </button>
        );
      })}
    </div>
  );
}

const FORMAT = {
  inr: (n: number) => inr(n, "compact"),
  inrFull: (n: number) => inr(n),
  num: (n: number) => num(n),
  pct: (n: number) => `${Math.round(n)}%`,
} as const;

/** Animated number: rolls from its previous value (or 0 on first show) to the new one. */
export function NumberRoll({ value, kind = "num", className }: { value: number; kind?: keyof typeof FORMAT; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const text = useTransform(mv, (v) => FORMAT[kind](Math.round(v)));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [mv, value, reduce]);
  return <motion.span className={cn("num", className)}>{text}</motion.span>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("shimmer rounded-lg", className)} aria-hidden />;
}

export function Empty({ icon, title, children, action, className }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-10 text-center", className)}>
      <div className="mb-3 grid size-11 place-items-center rounded-2xl bg-accent-soft text-accent [&_svg]:size-5">{icon}</div>
      <p className="text-[14px] font-semibold text-ink">{title}</p>
      {children && <p className="mt-1 max-w-[320px] text-[12.5px] text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** "How is this calculated?" every metric has a rule */
export function RuleTip({ rule }: { rule: string }) {
  return (
    <Tip label={<span><b className="font-semibold">How it&apos;s calculated: </b>{rule}</span>}>
      <button type="button" className="inline-grid size-5 place-items-center rounded-md text-faint transition hover:bg-surface-3 hover:text-muted" aria-label="How it's calculated">
        <Info className="size-3.5" />
      </button>
    </Tip>
  );
}

/** Thin progress meter */
export function Meter({ value, tone = "accent", className, label }: { value: number; tone?: "accent" | "warn" | "danger" | "info"; className?: string; label?: string }) {
  const bg = { accent: "bg-[var(--viz-1)]", warn: "bg-warn", danger: "bg-danger", info: "bg-info" }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)} role="meter" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.div className={cn("h-full w-full origin-left rounded-full", bg)} initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0, Math.min(100, value)) / 100 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
    </div>
  );
}
