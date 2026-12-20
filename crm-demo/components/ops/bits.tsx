"use client";
/**
 * Shared operations pieces (UI plan v2 §15): document chips, the order tracker (full, compact, vertical), the stock bar,
 * the KPI strip, status badges and task rows. Colour always comes with text, never alone.
 */
import { motion } from "motion/react";
import {
  Check, ClipboardCheck, Factory, Landmark, LayoutGrid, PackageOpen, Route, Truck, Warehouse, TriangleExclamationPoint, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { num } from "@/domain/money";
import type { OpsTask, OpsTone, Step, ZoneId } from "@/domain/erp/selectors";
import { cn } from "@/lib/cn";
import { useIntent, useNav } from "@/lib/hooks";
import { stagger } from "@/lib/motion";
import { Badge, type Tone } from "../ui/Badge";
import { NumberRoll, RuleTip } from "../ui/Bits";
import { Button } from "../ui/Button";

export const TONE: Record<OpsTone, Tone> = { neutral: "neutral", info: "info", ok: "ok", warn: "warn", danger: "danger", accent: "accent", hold: "hold" };
export const DOT: Record<OpsTone, string> = {
  neutral: "bg-faint", info: "bg-info", ok: "bg-[var(--viz-1)]", warn: "bg-warn", danger: "bg-danger", accent: "bg-[var(--viz-1)]", hold: "bg-hold",
};

export const ZONE_ICON: Record<ZoneId, LucideIcon> = {
  overview: LayoutGrid, receiving: PackageOpen, stores: Warehouse, floor: Factory, quality: ClipboardCheck, dispatch: Truck, road: Route, office: Landmark,
};
const ROUTE_ZONE: Record<string, ZoneId> = {
  operations: "overview", orders: "overview", inventory: "stores", purchase: "receiving", production: "floor", quality: "quality", dispatch: "dispatch", billing: "office",
};
/** The site zone an operations page belongs to (null for CRM pages) */
export const zoneOfPath = (path: string): ZoneId | null => ROUTE_ZONE[path.split("/").filter(Boolean)[0] ?? ""] ?? null;

export const ZONE_HREF: Record<ZoneId, string> = {
  overview: "/operations/", receiving: "/purchase/", stores: "/inventory/", floor: "/production/", quality: "/quality/", dispatch: "/dispatch/",
  road: "/dispatch/", office: "/billing/",
};

export function StatusBadge({ s, className }: { s: { label: string; tone: OpsTone }; className?: string }) {
  return (
    <Badge tone={TONE[s.tone]} dot className={className}>
      {s.label}
    </Badge>
  );
}

/** A document number that opens its record: "SO-2041" */
export function DocChip({ number, className, quiet }: { number: string; className?: string; quiet?: boolean }) {
  const { openDoc } = useNav();
  return (
    <button
      type="button"
      onClick={(e: MouseEvent) => {
        e.stopPropagation();
        openDoc(number);
      }}
      className={cn(
        "num inline-flex h-[22px] shrink-0 items-center rounded-md px-1.5 font-mono text-[11.5px] font-medium whitespace-nowrap transition",
        quiet ? "text-muted hover:bg-surface-3 hover:text-ink" : "bg-surface-3 text-ink-2 hover:bg-line hover:text-ink",
        className,
      )}
    >
      {number}
    </button>
  );
}

// ---------------------------------------------------------------- order tracker

function StepDot({ state, size = "md" }: { state: Step["state"]; size?: "sm" | "md" }) {
  const sm = size === "sm";
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full",
        sm ? "size-2.5" : "size-7",
        state === "done" && (sm ? "bg-[var(--viz-1)]" : "bg-[var(--viz-1)] text-white"),
        state === "current" && (sm ? "bg-brand ring-2 ring-[var(--viz-1)]/50" : "bg-brand text-on-brand shadow-brand"),
        state === "blocked" && (sm ? "bg-warn" : "bg-warn-soft text-warn ring-2 ring-warn/50"),
        state === "todo" && (sm ? "bg-line-2" : "border-[1.5px] border-line-2 bg-surface"),
      )}
    >
      {!sm && state === "done" && <Check className="size-3.5" strokeWidth={3} />}
      {!sm && state === "blocked" && <TriangleExclamationPoint className="size-3.5" />}
      {!sm && state === "current" && <span className="size-2 rounded-full bg-on-brand" />}
      {!sm && state === "current" && (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full ring-2 ring-[var(--viz-1)]"
          initial={{ opacity: 0.6, scale: 1 }}
          animate={{ opacity: 0, scale: 1.7 }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
        />
      )}
    </span>
  );
}

const STATE_WORD: Record<Step["state"], string> = { done: "done", current: "now", blocked: "blocked", todo: "to come" };

/** Where an order is, from Confirmed to Paid. Full on wide screens, vertical in drawers and on phones, compact in rows. */
export function OrderTracker({ steps, variant = "full", className }: { steps: Step[]; variant?: "full" | "compact" | "vertical"; className?: string }) {
  const live = steps.find((s) => s.state === "current" || s.state === "blocked");
  if (variant === "compact") {
    return (
      <div className={cn("flex min-w-0 items-center gap-2", className)} aria-label={`Order status: ${live ? `${live.label}, ${STATE_WORD[live.state]}` : "completed"}`}>
        <div className="flex shrink-0 items-center" aria-hidden>
          {steps.map((s, k) => (
            <span key={s.key} className="flex items-center">
              {k > 0 && <span className={cn("h-[2px] w-2.5", s.state === "todo" ? "bg-line-2" : "bg-[var(--viz-1)]")} />}
              <StepDot state={s.state} size="sm" />
            </span>
          ))}
        </div>
        <span className={cn("truncate text-[12px] font-medium", live?.state === "blocked" ? "text-warn" : live ? "text-ink-2" : "text-accent")}>{live ? live.label : "Completed"}</span>
      </div>
    );
  }
  if (variant === "vertical") {
    return (
      <ol className={cn("space-y-0", className)}>
        {steps.map((s, k) => (
          <li key={s.key} className="relative flex gap-3 pb-3 last:pb-0">
            {k < steps.length - 1 && <span aria-hidden className={cn("absolute top-7 bottom-0 left-[13px] w-[2px]", s.state === "done" ? "bg-[var(--viz-1)]" : "bg-line")} />}
            <StepDot state={s.state} />
            <div className="min-w-0 pt-1">
              <p className={cn("text-[13px] leading-tight font-medium", s.state === "todo" ? "text-muted" : "text-ink")}>
                {s.label}
                {s.state !== "done" && s.state !== "todo" && <span className={cn("ml-2 text-[11px] font-semibold uppercase", s.state === "blocked" ? "text-warn" : "text-accent")}>{STATE_WORD[s.state]}</span>}
              </p>
              {s.state !== "todo" && <p className="mt-0.5 text-[12px] leading-snug text-muted">{s.detail}</p>}
            </div>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div className={className}>
      <ol className="hidden items-start sm:flex" aria-label="Order progress">
        {steps.map((s, k) => (
          <li key={s.key} className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            {k > 0 && (
              <span aria-hidden className="absolute top-[13px] right-1/2 left-[-50%] h-[2px] bg-line">
                <motion.span
                  className="absolute inset-0 origin-left bg-[var(--viz-1)]"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: s.state === "todo" ? 0 : 1 }}
                  transition={{ duration: 0.5, delay: k * 0.06, ease: [0.16, 1, 0.3, 1] }}
                />
              </span>
            )}
            <StepDot state={s.state} />
            <span className={cn("mt-2 px-1 text-[11.5px] leading-tight font-medium", s.state === "todo" ? "text-muted" : s.state === "blocked" ? "text-warn" : "text-ink")}>{s.label}</span>
            <span className="sr-only">, {STATE_WORD[s.state]}. {s.detail}</span>
          </li>
        ))}
      </ol>
      <OrderTracker steps={steps} variant="vertical" className="sm:hidden" />
      {live && (
        <p className={cn("mt-4 hidden items-start gap-2 rounded-xl px-3 py-2 text-[12.5px] sm:flex", live.state === "blocked" ? "bg-warn-soft text-warn" : "bg-surface-2 text-ink-2")}>
          <span className="font-semibold">{live.label}:</span>
          <span>{live.detail}</span>
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- stock bar

/** On hand, split into free, reserved and QC hold. On hand is never stored: it's the sum of the ledger. */
export function StockBar({ free, reserved, qcHold, unit, className, legend = true }: { free: number; reserved: number; qcHold: number; unit?: string; className?: string; legend?: boolean }) {
  const total = free + reserved + qcHold;
  const seg = [
    { key: "free", n: free, cls: "bg-[var(--viz-1)]", label: "Free" },
    { key: "reserved", n: reserved, cls: "bg-reserved", label: "Reserved" },
    { key: "hold", n: qcHold, cls: "bg-hold", label: "QC hold" },
  ].filter((x) => x.n > 0);
  return (
    <div className={className}>
      <div className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full bg-surface-3" role="img" aria-label={total ? `${seg.map((x) => `${x.label} ${num(x.n)}`).join(", ")}${unit ? ` ${unit}` : ""}` : "None on hand"}>
        {seg.map((x, k) => (
          <motion.span
            key={x.key}
            className={cn("h-full origin-left", x.cls, k === 0 && "rounded-l-full", k === seg.length - 1 && "rounded-r-full")}
            style={{ width: `${(x.n / total) * 100}%` }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          />
        ))}
      </div>
      {legend && (
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
          {total === 0 ? (
            <span>None on hand</span>
          ) : (
            seg.map((x) => (
              <span key={x.key} className="inline-flex items-center gap-1">
                <span className={cn("size-2 rounded-[3px]", x.cls)} aria-hidden />
                {x.label} <span className="num font-medium text-ink-2">{num(x.n)}</span>
              </span>
            ))
          )}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- KPI strip

export interface Kpi {
  key: string;
  label: string;
  value: number;
  kind?: "num" | "inr";
  sub?: ReactNode;
  tone?: OpsTone;
  rule: string;
  href?: string;
}

/** Orders in flight, late, shortages, stock value, to collect…: each opens the list behind it */
export function KpiStrip({ items, className }: { items: Kpi[]; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6", className)}>
      {items.map((k, i) => {
        const body = (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 truncate text-[12px] font-medium text-muted">
                {k.tone && k.tone !== "neutral" && <span className={cn("size-1.5 shrink-0 rounded-full", DOT[k.tone])} aria-hidden />}
                {k.label}
              </span>
              <RuleTip rule={k.rule} />
            </div>
            <NumberRoll value={k.value} kind={k.kind === "inr" ? "inr" : "num"} className={cn("display mt-1 block text-[24px] leading-none font-semibold", k.tone === "danger" ? "text-danger" : k.tone === "warn" ? "text-warn" : "text-ink")} />
            {k.sub && <span className="mt-1.5 block truncate text-[11.5px] text-muted">{k.sub}</span>}
          </>
        );
        const cls = "block rounded-2xl border border-line bg-surface px-4 py-3 shadow-card transition";
        return (
          <motion.div key={k.key} {...stagger(i)}>
            {k.href ? (
              <Link href={k.href} className={cn(cls, "hover:-translate-y-0.5 hover:border-line-2 hover:shadow-lift")}>
                {body}
              </Link>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- tasks

/** One thing to do, with the button that does it (Receive, Start, Inspect, Dispatch…) */
export function TaskRow({ t, compact }: { t: OpsTask; compact?: boolean }) {
  const run = useIntent();
  const Icon = ZONE_ICON[t.zone];
  return (
    <motion.li layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} className="group flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2">
      <span className={cn("relative grid size-8 shrink-0 place-items-center rounded-xl bg-surface-3 text-ink-2 [&_svg]:size-4")}>
        <Icon />
        <span className={cn("absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-surface", DOT[t.tone])} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium text-ink">{t.title}</p>
        {!compact && <p className="truncate text-[12px] text-muted">{t.detail}</p>}
      </div>
      <Button size="xs" variant={t.tone === "accent" ? "primary" : "secondary"} onClick={() => run(t.action.intent)} className="shrink-0">
        {t.action.label}
      </Button>
    </motion.li>
  );
}

/** Small "Simulated" tag for GPS, e-way bill numbers and Tally files (UI plan v2 principle 7) */
export function Simulated({ className }: { className?: string }) {
  return (
    <Badge tone="violet" className={cn("h-[18px] px-1.5 text-[10.5px] tracking-wide uppercase", className)} title="A simulation in this demo, not a real government or GPS system">
      Simulated
    </Badge>
  );
}
