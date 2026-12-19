"use client";
/**
 * Charts, built on the dataviz method: one hue for magnitude, an ordinal ramp for ordered stages,
 * thin marks with 4px rounded data ends on the baseline, recessive grid, text in text inks only,
 * a hover layer on every plot, and a screen-reader table for every chart.
 */
import { AnimatePresence, motion } from "motion/react";
import { useId, useState, type ReactNode } from "react";
import { inr } from "@/domain/money";
import { cn } from "@/lib/cn";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Small floating tooltip, positioned by the caller inside a relative box. */
function Tooltip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.08 } }}
      transition={{ duration: 0.14 }}
      className={cn(
        "pointer-events-none absolute z-20 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12px] whitespace-nowrap text-ink shadow-pop",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}

function SrTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const niceStep = (x: number) => {
  if (x <= 0) return 1;
  const e = Math.floor(Math.log10(x));
  const f = x / 10 ** e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * 10 ** e;
};

// ---------------------------------------------------------------- sparkline

export function Sparkline({
  values,
  labels,
  format = (n) => String(n),
  label,
  className,
}: {
  values: number[];
  labels?: string[];
  format?: (n: number) => string;
  label: string;
  className?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  const max = Math.max(1, ...values);
  const n = values.length;
  const pts = values.map((v, i) => [n === 1 ? 50 : (i / (n - 1)) * 100, 34 - (v / max) * 30] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = `${line} L100,36 L0,36 Z`;
  const show = hover ?? n - 1;
  const [px, py] = pts[show] ?? [100, 34];
  return (
    <div className={cn("relative h-9 w-full", className)} onMouseLeave={() => setHover(null)}>
      <svg viewBox="0 0 100 36" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={`sg${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--viz-1)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--viz-1)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <motion.path d={area} fill={`url(#sg${gid})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.2 }} />
        <motion.path
          d={line}
          fill="none"
          stroke="var(--viz-1)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, ease: EASE }}
        />
        {hover !== null && <line x1={px} x2={px} y1="0" y2="36" stroke="var(--viz-axis)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
      </svg>
      <span
        className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--viz-1)] shadow-[0_0_0_2px_var(--surface)]"
        style={{ left: `${px}%`, top: `${(py / 36) * 100}%` }}
        aria-hidden
      />
      {/* hover targets: one column per point, wider than the mark */}
      <div className="absolute inset-0 flex">
        {values.map((_, i) => (
          <span key={i} className="h-full flex-1" onMouseEnter={() => setHover(i)} />
        ))}
      </div>
      <AnimatePresence>
        {hover !== null && (
          <Tooltip key="t" className={cn("-top-8", px > 60 ? "right-0" : "left-0")}>
            <span className="text-muted">{labels?.[hover] ?? `Point ${hover + 1}`}: </span>
            <b className="num font-semibold">{format(values[hover])}</b>
          </Tooltip>
        )}
      </AnimatePresence>
      <SrTable caption={label} head={["Period", "Value"]} rows={values.map((v, i) => [labels?.[i] ?? `${i + 1}`, format(v)])} />
    </div>
  );
}

// ---------------------------------------------------------------- monthly columns with target reference

export function MonthColumns({
  points,
  target,
  label,
  partialLast = true,
  height = 210,
}: {
  points: { label: string; value: number; count: number }[];
  target?: number;
  label: string;
  partialLast?: boolean;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const raw = Math.max(1, target ?? 0, ...points.map((p) => p.value));
  const step = niceStep(raw / 3);
  const top = step * Math.ceil(raw / step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <div className="relative ml-12" style={{ height }}>
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-[var(--viz-grid)]" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="num absolute -top-2 -left-12 w-10 text-right text-[11px] text-muted">{t === 0 ? "0" : inr(t, "compact")}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end justify-around gap-2 px-1">
          {points.map((p, i) => {
            const partial = partialLast && i === points.length - 1;
            const on = hover === i;
            return (
              <div
                key={p.label}
                tabIndex={0}
                role="img"
                aria-label={`${p.label}: ${inr(p.value)} from ${p.count}`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="relative flex h-full max-w-[56px] flex-1 cursor-default items-end justify-center rounded-md outline-offset-2"
              >
                <motion.div
                  className={cn("w-full origin-bottom rounded-t-[4px] transition-[filter]", on && "brightness-110")}
                  style={{
                    height: `${(p.value / top) * 100}%`,
                    background: partial
                      ? "repeating-linear-gradient(135deg, var(--viz-1) 0 5px, color-mix(in oklab, var(--viz-1) 55%, var(--surface)) 5px 8px)"
                      : "var(--viz-1)",
                  }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.7, delay: 0.05 + i * 0.06, ease: EASE }}
                />
                <AnimatePresence>
                  {on && (
                    <Tooltip key="t" className="bottom-[calc(100%+6px)] left-1/2 -translate-x-1/2">
                      <p className="font-semibold">
                        {p.label}
                        {partial ? " (so far)" : ""}
                      </p>
                      <p className="num">
                        Won {inr(p.value, "compact")} · {p.count} {p.count === 1 ? "deal" : "deals"}
                      </p>
                      {target ? <p className="num text-muted">{Math.round((p.value / target) * 100)}% of target</p> : null}
                    </Tooltip>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
        {target ? (
          <div className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-[var(--viz-ref)]" style={{ bottom: `${(target / top) * 100}%` }}>
            <span className="num absolute -top-[19px] right-0 rounded bg-surface/90 px-1 text-[11px] font-medium text-ink-2">Target {inr(target, "compact")}</span>
          </div>
        ) : null}
      </div>
      <div className="mt-2 ml-12 flex justify-around gap-2 px-1">
        {points.map((p, i) => (
          <span key={p.label} className={cn("max-w-[56px] flex-1 text-center text-[11.5px]", hover === i ? "font-medium text-ink" : "text-muted")}>
            {p.label}
          </span>
        ))}
      </div>
      <SrTable caption={label} head={["Month", "Won value", "Deals"]} rows={points.map((p) => [p.label, inr(p.value), p.count])} />
    </div>
  );
}

// ---------------------------------------------------------------- ranked horizontal bars (single hue)

export interface BarItem {
  key: string;
  label: ReactNode;
  value: number;
  display: string;
  sub?: ReactNode;
  tip?: ReactNode;
  /** ordinal ramp step 1-4 instead of the single magnitude hue */
  ramp?: 1 | 2 | 3 | 4;
  onClick?: () => void;
}

export function HBars({ items, label, max: forcedMax, className }: { items: BarItem[]; label: string; max?: number; className?: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = forcedMax ?? Math.max(1, ...items.map((x) => x.value));
  return (
    <div className={cn("relative", className)}>
      <ul className="space-y-3">
        {items.map((it, i) => {
          const Tag = it.onClick ? "button" : "div";
          return (
            <li key={it.key} className="relative" onMouseEnter={() => setHover(it.key)} onMouseLeave={() => setHover(null)}>
              <Tag onClick={it.onClick} className={cn("block w-full text-left", it.onClick && "group cursor-pointer")}>
                <span className="flex items-baseline justify-between gap-3 text-[12.5px]">
                  <span className={cn("min-w-0 truncate text-ink-2", it.onClick && "group-hover:text-ink group-hover:underline")}>{it.label}</span>
                  <span className="num shrink-0 font-medium text-ink">{it.display}</span>
                </span>
                <span className="mt-1.5 block h-2.5 w-full border-l border-[var(--viz-axis)]">
                  <motion.span
                    className={cn("block h-full origin-left rounded-r-[4px]", hover === it.key && "brightness-110")}
                    style={{ width: `${Math.max(it.value > 0 ? 1.5 : 0, (it.value / max) * 100)}%`, background: it.ramp ? `var(--viz-r${it.ramp})` : "var(--viz-1)" }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.7, delay: 0.04 + i * 0.05, ease: EASE }}
                  />
                </span>
                {it.sub && <span className="mt-1 block text-[11.5px] text-muted">{it.sub}</span>}
              </Tag>
              <AnimatePresence>
                {hover === it.key && it.tip && (
                  <Tooltip key="t" className="right-0 bottom-[calc(100%-2px)]">
                    {it.tip}
                  </Tooltip>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
      <SrTable caption={label} head={["Item", "Value"]} rows={items.map((x) => [typeof x.label === "string" ? x.label : x.key, x.display])} />
    </div>
  );
}

// ---------------------------------------------------------------- funnel (ordinal ramp, left-anchored for comparison)

export function Funnel({ steps, label }: { steps: { key: string; label: string; count: number; pct: number; ramp: 1 | 2 | 3 | 4 }[]; label: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...steps.map((s) => s.count));
  return (
    <div className="relative">
      <ol className="space-y-1">
        {steps.map((s, i) => {
          const prev = steps[i - 1];
          const conv = prev && prev.count ? Math.round((s.count / prev.count) * 100) : null;
          return (
            <li key={s.key} onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)} className="relative grid grid-cols-[112px_1fr_92px] items-center gap-3 py-1">
              <span className="truncate text-[12.5px] text-ink-2">{s.label}</span>
              <span className="relative block h-6 border-l border-[var(--viz-axis)]">
                <motion.span
                  className={cn("absolute inset-y-0 left-0 origin-left rounded-r-[4px]", hover === s.key && "brightness-110")}
                  style={{ width: `${Math.max(s.count ? 1.5 : 0, (s.count / max) * 100)}%`, background: `var(--viz-r${s.ramp})` }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.75, delay: i * 0.07, ease: EASE }}
                />
              </span>
              <span className="num text-right text-[12.5px]">
                <b className="font-semibold text-ink">{s.count}</b> <span className="text-muted">· {Math.round(s.pct)}%</span>
              </span>
              <AnimatePresence>
                {hover === s.key && (
                  <Tooltip key="t" className="bottom-[calc(100%-4px)] left-[124px]">
                    <p className="font-semibold">{s.label}</p>
                    <p className="num">
                      {s.count} reached · {Math.round(s.pct)}% of all
                    </p>
                    {conv !== null && <p className="num text-muted">{conv}% of the previous step</p>}
                  </Tooltip>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ol>
      <SrTable caption={label} head={["Stage", "Reached", "Share of all"]} rows={steps.map((s) => [s.label, s.count, `${Math.round(s.pct)}%`])} />
    </div>
  );
}

/** Legend for charts with two or more series (identity is never colour alone: each swatch has a name). */
export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-2">
      {items.map((it) => (
        <li key={it.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: it.color }} aria-hidden />
          {it.label}
        </li>
      ))}
    </ul>
  );
}
