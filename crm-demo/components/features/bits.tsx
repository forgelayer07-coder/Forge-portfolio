"use client";
/** Shared CRM pieces: stage chip and stepper, quote status, activity bubble, ledger row, next-step guidance. */
import { motion } from "motion/react";
import {
  ArrowRightLeft, Ban, Check, CircleCheck, FilePen, FileText, Flag, Handshake, Hourglass, Plus, RotateCcw, ShieldCheck, Sparkles, Undo2, UserRound, Zap, ShoppingBag, Unlock, Play, Cog, ClipboardCheck, BadgeCheck, CircleX, PackageOpen, PackageCheck, SlidersHorizontal, Package, Truck, MapPin, ReceiptText, FileCode, IndianRupee, CalendarClock,
} from "lucide-react";
import type { ReactNode } from "react";
import { lc, type Blueprint } from "@/domain/blueprints";
import { age, fmtTime, relDay } from "@/domain/dates";
import { quoteState } from "@/domain/quote";
import { nextStepOf, quotesOf, userOf } from "@/domain/selectors";
import { STAGE_ORDER, missingQualification, rank } from "@/domain/stages";
import type { Activity, ActivityType, CrmData, Deal, Fact, FactKind, Millis, Quote, StageId } from "@/domain/types";
import { cn } from "@/lib/cn";
import { ACTIVITY_ICON } from "@/lib/icons";
import { spring } from "@/lib/motion";
import { Badge, type Tone } from "../ui/Badge";
import { Tip } from "../ui/Menu";

export const STAGE_TONE: Record<StageId, Tone> = {
  new: "info",
  contacted: "info",
  qualified: "neutral",
  analysis: "neutral",
  proposal: "violet",
  negotiation: "warn",
  won: "ok",
  lost: "danger",
};

/** Ordinal stage colour (validated green ramp) for column headers and funnel bars */
export const STAGE_RAMP: Partial<Record<StageId, string>> = {
  new: "var(--viz-r1)",
  contacted: "var(--viz-r1)",
  qualified: "var(--viz-r1)",
  analysis: "var(--viz-r2)",
  proposal: "var(--viz-r3)",
  negotiation: "var(--viz-r4)",
  won: "var(--viz-r4)",
};

export function StageChip({ stage, bp }: { stage: StageId; bp: Blueprint }) {
  return (
    <Badge tone={STAGE_TONE[stage]} dot>
      {bp.stages[stage]}
    </Badge>
  );
}

/** The thread's journey. Click a step to move there (rules still apply). */
export function StageStepper({ deal, bp, onPick }: { deal: Deal; bp: Blueprint; onPick: (s: StageId, el: HTMLElement) => void }) {
  const steps = STAGE_ORDER.slice(0, 7);
  const cur = deal.stage === "lost" ? -1 : rank(deal.stage);
  const lostAt = deal.stage === "lost" ? rank(deal.history.at(-2)?.stage ?? "new") : -1;
  return (
    <ol className="flex items-start" aria-label="Stages">
      {steps.map((s, i) => {
        const done = i < cur || (deal.stage === "won" && i === 6);
        const current = i === cur && deal.stage !== "won";
        const lostHere = i === lostAt;
        return (
          <li key={s} className="relative flex min-w-0 flex-1 flex-col items-center">
            {i > 0 && (
              <span className="absolute top-[11px] right-1/2 left-[-50%] h-[2px] rounded-full bg-line" aria-hidden>
                <motion.span className="block h-full origin-left rounded-full bg-[var(--viz-1)]" initial={false} animate={{ scaleX: i <= cur || deal.stage === "won" ? 1 : 0 }} transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }} />
              </span>
            )}
            <Tip label={`${bp.stages[s]}${current ? " (current)" : done ? " (done)" : ""}`}>
              <button
                onClick={(e) => onPick(s, e.currentTarget)}
                aria-current={current ? "step" : undefined}
                aria-label={`Move to ${bp.stages[s]}`}
                className={cn(
                  "relative z-[1] grid size-6 place-items-center rounded-full border-2 text-[10px] font-bold transition-[transform,background-color,border-color] hover:scale-110",
                  done && "border-[var(--viz-1)] bg-[var(--viz-1)] text-white",
                  current && "border-ink bg-surface text-ink shadow-[0_0_0_4px_color-mix(in_oklab,var(--brand)_55%,transparent)]",
                  !done && !current && "border-line-2 bg-surface text-faint",
                  lostHere && "border-danger bg-danger-soft text-danger",
                )}
              >
                {done ? <Check className="size-3" strokeWidth={3.5} /> : lostHere ? <Ban className="size-3" /> : current ? <motion.span layoutId={`cur-${deal.id}`} className="size-2 rounded-full bg-ink" transition={spring} /> : null}
              </button>
            </Tip>
            <span className={cn("mt-1.5 w-full truncate px-0.5 text-center text-[10.5px] leading-tight", current ? "font-semibold text-ink" : done ? "text-ink-2" : "text-muted")}>{bp.stages[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function QuoteBadge({ q }: { q: Quote }) {
  const st = quoteState(q);
  return (
    <Badge tone={st.tone} dot>
      {st.label}
    </Badge>
  );
}

export function ActivityBubble({ type, tone = "neutral", className }: { type: ActivityType; tone?: "neutral" | "danger" | "accent"; className?: string }) {
  const Icon = ACTIVITY_ICON[type];
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-[10px] [&_svg]:size-4",
        tone === "danger" ? "bg-danger-soft text-danger" : tone === "accent" ? "bg-accent-soft text-accent" : "bg-surface-3 text-ink-2",
        className,
      )}
    >
      <Icon />
    </span>
  );
}

const FACT_ICON: Partial<Record<FactKind, typeof Check>> = {
  "deal.created": Sparkles,
  "deal.assigned": UserRound,
  "deal.stage": ArrowRightLeft,
  "deal.qualified": CircleCheck,
  "deal.won": Handshake,
  "deal.lost": Ban,
  "deal.reopened": RotateCcw,
  "deal.updated": FilePen,
  "activity.done": Check,
  "activity.planned": Hourglass,
  "activity.rescheduled": Hourglass,
  "promise.added": Flag,
  "promise.kept": Flag,
  "promise.broken": Flag,
  "quote.created": FilePen,
  "quote.updated": FilePen,
  "quote.revised": FilePen,
  "quote.issued": FileText,
  "quote.approval_requested": ShieldCheck,
  "quote.approved": ShieldCheck,
  "quote.rejected": ShieldCheck,
  undo: Undo2,
  // operations
  "so.created": ShoppingBag,
  "so.cancelled": Ban,
  "so.hold_released": Unlock,
  "wo.planned": CalendarClock,
  "wo.started": Play,
  "wo.stage": Cog,
  "wo.completed": CircleCheck,
  "wo.rework": RotateCcw,
  "wo.cancelled": Ban,
  "qc.created": ClipboardCheck,
  "qc.passed": BadgeCheck,
  "qc.rejected": CircleX,
  "po.created": PackageOpen,
  "po.approval_requested": ShieldCheck,
  "po.approved": ShieldCheck,
  "po.rejected": ShieldCheck,
  "po.cancelled": Ban,
  "grn.received": PackageCheck,
  "stock.adjust_requested": SlidersHorizontal,
  "stock.adjusted": SlidersHorizontal,
  "stock.adjust_rejected": SlidersHorizontal,
  "ship.packed": Package,
  "ship.dispatched": Truck,
  "ship.checkpoint": MapPin,
  "ship.delivered": MapPin,
  "invoice.issued": ReceiptText,
  "invoice.exported": FileCode,
  "payment.received": IndianRupee,
  "payment.applied": IndianRupee,
};

/** One ledger entry in a timeline */
export function FactRow({ f, data, now, last }: { f: Fact; data: CrmData; now: Millis; last?: boolean }) {
  const auto = f.actorId === "automation";
  const sys = f.actorId === "system";
  const actor = !auto && !sys ? userOf(data, f.actorId) : undefined;
  const Icon = f.kind === "activity.logged" ? ACTIVITY_ICON[(data.activities.find((a) => a.id === f.entityId)?.type ?? "note") as ActivityType] : (FACT_ICON[f.kind] ?? Plus);
  const tone =
    f.kind === "deal.won" || f.kind === "promise.kept" || f.kind === "quote.approved" || f.kind === "qc.passed" || f.kind === "payment.received" || f.kind === "ship.delivered"
      ? "bg-brand text-on-brand"
      : f.kind === "deal.lost" || f.kind === "promise.broken" || f.kind === "quote.rejected" || f.kind === "qc.rejected" || f.kind === "po.rejected"
        ? "bg-danger-soft text-danger"
        : auto
          ? "bg-violet-soft text-violet"
          : "bg-surface-3 text-ink-2";
  return (
    <li className="relative flex gap-3 pb-4">
      {!last && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-line" aria-hidden />}
      <span className={cn("relative grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-3.5", tone)}>
        <Icon />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <p className="text-[13px] leading-snug text-ink">{f.summary}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
          {auto ? (
            <span className="inline-flex items-center gap-1 font-medium text-violet">
              <Zap className="size-3" /> Automation
            </span>
          ) : sys ? (
            <span>System</span>
          ) : (
            <span>{actor?.first ?? "Someone"}</span>
          )}
          <span aria-hidden>·</span>
          <time dateTime={new Date(f.at).toISOString()} title={new Date(f.at).toLocaleString("en-IN")}>
            {age(f.at, now) === "just now" ? "just now" : `${relDay(f.at, now)}, ${fmtTime(f.at)}`}
          </time>
        </p>
      </div>
    </li>
  );
}

export interface NextStep {
  title: string;
  detail?: string;
  tone: "accent" | "warn" | "danger" | "violet" | "neutral";
  activity?: Activity;
  action?: { label: string; run: "log" | "plan" | "qualify" | "quote" | "open-quote" | "won" | "reopen" };
  quote?: Quote;
}

/** "Next action is always one click away": the single most useful thing to do on this thread now. */
export function suggestNext(data: CrmData, deal: Deal, bp: Blueprint, now: Millis): NextStep {
  const v = bp.vocab;
  const planned = nextStepOf(data, deal.id);
  if (deal.stage === "won") return { title: `${v.deal} won`, detail: `Closed ${relDay(deal.closedAt!, now).toLowerCase()}. The order can flow to operations next.`, tone: "accent" };
  if (deal.stage === "lost") return { title: `Lost: ${deal.lostReason}`, detail: "Managers can reopen it if the customer comes back.", tone: "neutral", action: { label: "Reopen", run: "reopen" } };
  const quotes = quotesOf(data, deal.id);
  const draft = quotes.find((q) => q.status === "draft");
  if (draft?.approval?.status === "pending") {
    return { title: "Waiting for discount approval", detail: `Draft v${draft.version} asks for ${draft.approval.discountPct}% off. A manager decides in Approvals.`, tone: "violet", quote: draft, action: { label: "Open draft", run: "open-quote" } };
  }
  if (planned) {
    const overdue = planned.dueAt! < now;
    return {
      title: planned.subject,
      detail: `${overdue ? "Overdue: was due" : "Due"} ${relDay(planned.dueAt!, now).toLowerCase()}, ${fmtTime(planned.dueAt!)}`,
      tone: overdue ? "danger" : "accent",
      activity: planned,
    };
  }
  switch (deal.stage) {
    case "new":
      return { title: "Make the first contact", detail: "Logging the first call moves it to Contacted automatically.", tone: "warn", action: { label: "Log call", run: "log" } };
    case "contacted": {
      const miss = missingQualification(deal.qualification);
      return { title: `Qualify this ${lc(v.enquiry)}`, detail: miss.length ? `Missing: ${miss.join(", ")}.` : "All set: move it to the next stage.", tone: "warn", action: { label: "Qualify", run: "qualify" } };
    }
    case "qualified":
      return { title: `Plan a ${lc(bp.visit)}`, detail: "Understand the requirement in detail before pricing.", tone: "warn", action: { label: "Plan it", run: "plan" } };
    case "analysis":
      return draft
        ? { title: `Finish draft v${draft.version} and issue it`, detail: `Issuing moves it to ${bp.stages.proposal} automatically.`, tone: "warn", quote: draft, action: { label: "Open draft", run: "open-quote" } }
        : { title: `Create the ${lc(v.quote)}`, detail: "Lines are filled from the captured requirement.", tone: "warn", action: { label: `Create ${lc(v.quote)}`, run: "quote" } };
    case "proposal":
      return { title: "Plan the follow-up", detail: `Nothing is scheduled. Agree the next step with the ${lc(v.account)}.`, tone: "warn", action: { label: "Plan follow-up", run: "plan" } };
    default:
      return { title: "Close it", detail: "Mark it won when the order or signature arrives.", tone: "warn", action: { label: "Mark won", run: "won" } };
  }
}

export function Section({ title, action, children, className }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mt-5", className)}>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[12px] font-semibold tracking-wide text-muted uppercase">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export const toLocalInput = (t: Millis) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fromLocalInput = (s: string) => new Date(s).getTime();
