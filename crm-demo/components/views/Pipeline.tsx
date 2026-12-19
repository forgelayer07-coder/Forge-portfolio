"use client";
/**
 * Pipeline board. Drag a card between stages: while it is in the air, every column shows whether the
 * blueprint's rules allow the move, before you let go. Won and Lost appear as drop zones during a drag.
 */
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { Ban, CalendarClock, Check, ChevronRight, LayoutGrid, List, Lock, Plus, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { moveStage } from "@/domain/commands";
import { daysBetween, fmtDate, relDay } from "@/domain/dates";
import { inr } from "@/domain/money";
import { can, type Problem } from "@/domain/policy";
import { dealOf, inScope, nextStepOf, stalledDeals, userOf, weighted, type Scope } from "@/domain/selectors";
import { BOARD_STAGES, LEAD_STAGES, PROBABILITY, checkMove, liveQuote, rank } from "@/domain/stages";
import type { Deal, Id, StageId } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct, useNav } from "@/lib/hooks";
import { ACTIVITY_ICON } from "@/lib/icons";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { QuoteBadge, StageChip } from "../features/bits";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, PageHeader } from "../ui/Card";

const RAMP: Record<string, string> = { qualified: "var(--viz-r1)", analysis: "var(--viz-r2)", proposal: "var(--viz-r3)", negotiation: "var(--viz-r4)" };

const collide: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

// remembers the end of the last drag, so the click that follows it does not open the card
let lastDragEnd = 0;

export function PipelineView() {
  const actor = useActor();
  return <Pipeline key={actor.id} />;
}

function Pipeline() {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const act = useAct();
  const { openDeal } = useNav();
  const v = bp.vocab;
  const [view, setView] = useState<"board" | "list">("board");
  const [scope, setScope] = useState<Scope>(actor.role === "exec" ? "mine" : "team");
  const [activeId, setActiveId] = useState<Id | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [shake, setShake] = useState<{ id: Id; n: number } | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Space picks up and drops; Enter stays free to open the card
    useSensor(KeyboardSensor, { keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] } }),
  );

  const deals = useMemo(
    () => data.deals.filter((d) => BOARD_STAGES.includes(d.stage) && inScope(d, scope, actor.id)).sort((a, b) => b.value - a.value),
    [data.deals, scope, actor.id],
  );
  const stalled = useMemo(() => new Set(stalledDeals(data, now).map((s) => s.deal.id)), [data, now]);
  const leads = data.deals.filter((d) => LEAD_STAGES.includes(d.stage) && inScope(d, scope, actor.id)).length;
  const active = activeId ? dealOf(data, activeId) : undefined;
  const verdict = (to: StageId): Problem | null | "same" => (!active ? null : active.stage === to ? "same" : checkMove(data, bp, actor, active, to));
  const total = deals.reduce((s, d) => s + d.value, 0);
  const wsum = deals.reduce((s, d) => s + weighted(d), 0);

  const onStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onOver = (e: DragOverEvent) => setOverId(e.over ? String(e.over.id) : null);
  const onEnd = (e: DragEndEvent) => {
    lastDragEnd = Date.now();
    const id = String(e.active.id);
    const to = e.over ? (String(e.over.id) as StageId) : null;
    setActiveId(null);
    setOverId(null);
    const deal = dealOf(data, id);
    if (!to || !deal || deal.stage === to) return;
    if (to === "lost" && can.editDeal(actor, deal)) {
      useUi.getState().open({ type: "lost", dealId: id });
      return;
    }
    const r = e.active.rect.current.translated;
    const origin = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined;
    const o = act(moveStage, { dealId: id, to }, origin);
    if (!o.ok) setShake({ id, n: lastDragEnd });
  };

  return (
    <div>
      <PageHeader
        title="Pipeline"
        sub={
          <>
            {deals.length} open on the board · <b className="num font-semibold text-ink-2">{inr(total, "compact")}</b> · weighted{" "}
            <b className="num font-semibold text-ink-2">{inr(wsum, "compact")}</b>
          </>
        }
        actions={
          <>
            <Segmented
              id="pipe-scope"
              value={scope}
              onChange={setScope}
              options={[
                { value: "mine", label: "Mine" },
                { value: "team", label: "Team" },
              ]}
            />
            <Segmented
              id="pipe-view"
              value={view}
              onChange={setView}
              options={[
                { value: "board", label: <><LayoutGrid /> Board</> },
                { value: "list", label: <><List /> List</> },
              ]}
            />
            <Button variant="primary" onClick={() => useUi.getState().open({ type: "enquiry" })}>
              <Plus /> New {v.enquiry.toLowerCase()}
            </Button>
          </>
        }
      />

      <Link href="/leads/" className="group mb-4 flex items-center gap-3 rounded-xl border border-dashed border-line-2 bg-surface/70 px-4 py-2.5 text-[13px] text-ink-2 transition hover:border-accent/40 hover:bg-surface">
        <span className="num grid size-7 place-items-center rounded-lg bg-surface-3 text-[12px] font-semibold text-ink">{leads}</span>
        <span className="flex-1">
          {v.enquiries} in {bp.stages.new} and {bp.stages.contacted} reach this board once they are qualified.
        </span>
        <ChevronRight className="size-4 text-faint transition group-hover:translate-x-0.5" />
      </Link>

      {view === "board" ? (
        <DndContext sensors={sensors} collisionDetection={collide} onDragStart={onStart} onDragOver={onOver} onDragEnd={onEnd} onDragCancel={() => {
            setActiveId(null);
            setOverId(null);
          }}>
          <div className="scroll-fade-x -mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-2 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4 lg:overflow-visible">
            {BOARD_STAGES.map((s) => (
              <Column key={s} stage={s} deals={deals.filter((d) => d.stage === s)} verdict={verdict(s)} isOver={overId === s} dragging={!!active} stalled={stalled} shake={shake} onOpen={openDeal} />
            ))}
          </div>
          <AnimatePresence>{active && <EndZones key="zones" won={verdict("won")} lost={verdict("lost")} overId={overId} />}</AnimatePresence>
          <DragOverlay dropAnimation={null}>
            {active ? (
              <div className="dragging-card rotate-[2.5deg] cursor-grabbing">
                <CardFace deal={active} stalled={stalled.has(active.id)} lifted />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <ListView deals={deals} onOpen={openDeal} />
      )}
    </div>
  );
}

function Column({
  stage, deals, verdict, isOver, dragging, stalled, shake, onOpen,
}: {
  stage: StageId; deals: Deal[]; verdict: Problem | null | "same"; isOver: boolean; dragging: boolean; stalled: Set<Id>; shake: { id: Id; n: number } | null; onOpen: (id: Id) => void;
}) {
  const bp = useBlueprint();
  const { setNodeRef } = useDroppable({ id: stage });
  const blocked = dragging && verdict && verdict !== "same";
  const ok = dragging && verdict === null;
  const value = deals.reduce((s, d) => s + d.value, 0);
  return (
    <section
      ref={setNodeRef}
      aria-label={bp.stages[stage]}
      className={cn(
        "flex w-[290px] shrink-0 snap-start flex-col rounded-2xl border bg-surface-2/80 transition-[border-color,background-color,box-shadow] duration-200 lg:w-auto",
        blocked ? (isOver ? "border-danger/60 bg-danger-soft/50" : "border-dashed border-danger/30") : ok ? (isOver ? "border-accent/60 bg-accent-soft/60 shadow-[0_0_0_4px_color-mix(in_oklab,var(--brand)_35%,transparent)]" : "border-dashed border-accent/40") : "border-line",
      )}
    >
      <header className="relative px-3.5 pt-3 pb-2.5">
        <span className="absolute inset-x-3.5 top-0 h-[3px] rounded-b-full" style={{ background: RAMP[stage] }} aria-hidden />
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
            {bp.stages[stage]}
            <span className="num rounded-full bg-surface px-1.5 text-[11.5px] font-medium text-muted shadow-xs">{deals.length}</span>
          </h2>
          <span className="text-[11.5px] text-muted">{PROBABILITY[stage]}%</span>
        </div>
        <p className="num mt-0.5 text-[12px] text-muted">{inr(value, "compact")}</p>
        <AnimatePresence>
          {dragging && verdict !== "same" && (
            <motion.p
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className={cn("mt-1.5 flex items-start gap-1.5 overflow-hidden text-[11.5px] leading-snug font-medium", blocked ? "text-danger" : "text-accent")}
            >
              {blocked ? <Lock className="mt-px size-3 shrink-0" /> : <Check className="mt-px size-3 shrink-0" />}
              {blocked ? (verdict as Problem).title : "Drop to move here"}
            </motion.p>
          )}
        </AnimatePresence>
      </header>
      <ul className="flex min-h-[340px] flex-1 flex-col gap-2 px-2 pb-2">
        <AnimatePresence initial={false}>
          {deals.map((d) => (
            <DraggableCard key={d.id} deal={d} stalled={stalled.has(d.id)} shake={shake?.id === d.id ? shake.n : 0} onOpen={onOpen} />
          ))}
        </AnimatePresence>
        {deals.length === 0 && <li className="grid flex-1 place-items-center rounded-xl border border-dashed border-line-2 text-[12px] text-faint">Nothing here</li>}
      </ul>
    </section>
  );
}

function DraggableCard({ deal, stalled, shake, onOpen }: { deal: Deal; stalled: boolean; shake: number; onOpen: (id: Id) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: deal.id });
  const [scope, animate] = useAnimate<HTMLLIElement>();
  useEffect(() => {
    // a blocked drop: the card shakes "no" while the notice explains the rule
    if (shake && scope.current) animate(scope.current, { x: [0, -8, 8, -5, 5, 0] }, { duration: 0.4 });
  }, [shake, animate, scope]);
  return (
    <motion.li
      ref={scope}
      layout
      layoutId={`card-${deal.id}`}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: isDragging ? 0.35 : 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
    >
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        onClick={() => Date.now() - lastDragEnd > 250 && onOpen(deal.id)}
        onKeyDown={(e) => {
          listeners?.onKeyDown?.(e);
          if (e.key === "Enter") onOpen(deal.id);
        }}
        className="cursor-grab touch-none rounded-xl outline-offset-2 active:cursor-grabbing"
        aria-roledescription="Draggable card. Press space to pick up, arrows to move, space to drop. Enter opens it."
      >
        <CardFace deal={deal} stalled={stalled} />
      </div>
    </motion.li>
  );
}

function CardFace({ deal, stalled, lifted }: { deal: Deal; stalled: boolean; lifted?: boolean }) {
  const data = useData();
  const now = useNow();
  const acc = data.accounts.find((a) => a.id === deal.accountId);
  const owner = userOf(data, deal.ownerId);
  const next = nextStepOf(data, deal.id);
  const quote = liveQuote(data, deal.id) ?? data.quotes.filter((q) => q.dealId === deal.id).sort((a, b) => b.version - a.version)[0];
  const late = deal.expectedCloseAt < now;
  const NextIcon = next ? ACTIVITY_ICON[next.type] : CalendarClock;
  return (
    <article className={cn("group rounded-xl border border-line bg-surface p-3 shadow-xs transition-[box-shadow,transform,border-color] duration-200", lifted ? "shadow-pop" : "hover:-translate-y-0.5 hover:border-line-2 hover:shadow-lift")}>
      <div className="flex items-center gap-2">
        <OrgMark name={acc?.name ?? "?"} size="sm" />
        <span className="min-w-0 flex-1 truncate text-[11.5px] text-muted">{acc?.name}</span>
        {stalled && <span className="size-2 shrink-0 rounded-full bg-warn shadow-[0_0_0_3px_color-mix(in_oklab,var(--warn)_20%,transparent)]" title="Going quiet" />}
      </div>
      <h3 className="mt-2 line-clamp-2 text-[13.5px] leading-snug font-semibold text-ink">{deal.title}</h3>
      <div className="mt-2 flex items-end justify-between gap-2">
        <span className="num display text-[17px] font-semibold text-ink">{inr(deal.value, "compact")}</span>
        {quote && <QuoteBadge q={quote} />}
      </div>
      <div className="mt-2.5 flex items-center gap-2 border-t border-line pt-2.5 text-[11.5px]">
        {owner && <Avatar user={owner} size="xs" />}
        <span className={cn("flex min-w-0 flex-1 items-center gap-1 truncate", next && next.dueAt! < now ? "text-danger" : "text-muted")}>
          <NextIcon className="size-3 shrink-0" />
          {next ? relDay(next.dueAt!, now) : "No next step"}
        </span>
        <span className={cn("shrink-0", late ? "font-medium text-danger" : "text-faint")}>{late ? `${daysBetween(deal.expectedCloseAt, now)}d late` : fmtDate(deal.expectedCloseAt)}</span>
      </div>
    </article>
  );
}

function EndZones({ won, lost, overId }: { won: Problem | null | "same"; lost: Problem | null | "same"; overId: string | null }) {
  const bp = useBlueprint();
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 40, transition: { duration: 0.16 } }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className="fixed inset-x-0 bottom-20 z-40 flex justify-center gap-3 px-4 md:bottom-6"
    >
      <Zone id="won" icon={<Trophy />} label={bp.stages.won} verdict={won} over={overId === "won"} tone="won" />
      <Zone id="lost" icon={<Ban />} label={bp.stages.lost} verdict={lost} over={overId === "lost"} tone="lost" />
    </motion.div>
  );
}

function Zone({ id, icon, label, verdict, over, tone }: { id: string; icon: ReactNode; label: string; verdict: Problem | null | "same"; over: boolean; tone: "won" | "lost" }) {
  const { setNodeRef } = useDroppable({ id });
  const blocked = verdict && verdict !== "same";
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "glass flex w-[min(320px,44vw)] items-center gap-3 rounded-2xl border-2 px-4 py-3.5 shadow-pop transition-all duration-200 [&>svg]:size-5",
        blocked
          ? "border-dashed border-danger/50 text-danger"
          : tone === "won"
            ? cn("border-[var(--viz-1)] text-ink", over && "scale-[1.04] bg-brand/40")
            : cn("border-danger/50 text-ink", over && "scale-[1.04] bg-danger-soft"),
      )}
    >
      {blocked ? <Lock /> : icon}
      <span className="min-w-0">
        <span className="block text-[13.5px] font-semibold">{blocked ? `Can't mark ${label.toLowerCase()} yet` : `Drop to mark ${label.toLowerCase()}`}</span>
        <span className="block truncate text-[11.5px] text-muted">{blocked ? (verdict as Problem).title : tone === "won" ? "Accepts the live quote, cancels open follow-ups" : "You'll be asked for the reason"}</span>
      </span>
    </div>
  );
}

function ListView({ deals, onOpen }: { deals: Deal[]; onOpen: (id: Id) => void }) {
  const data = useData();
  const bp = useBlueprint();
  const now = useNow();
  const rows = [...deals].sort((a, b) => rank(b.stage) - rank(a.stage) || b.value - a.value);
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-line text-[11.5px] font-medium tracking-wide text-muted uppercase">
              <th className="py-2.5 pr-3 pl-5 font-medium">{bp.vocab.deal}</th>
              <th className="px-3 font-medium">Stage</th>
              <th className="px-3 font-medium">Owner</th>
              <th className="px-3 font-medium">Close</th>
              <th className="px-3 text-right font-medium">Value</th>
              <th className="px-3 text-right font-medium">Weighted</th>
              <th className="pr-5 pl-3 font-medium">Quote</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const acc = data.accounts.find((a) => a.id === d.accountId);
              const owner = userOf(data, d.ownerId);
              const q = liveQuote(data, d.id);
              return (
                <tr key={d.id} onClick={() => onOpen(d.id)} className="group cursor-pointer border-b border-line last:border-0 hover:bg-surface-2">
                  <td className="py-2.5 pr-3 pl-5">
                    <p className="max-w-[320px] truncate font-semibold text-ink group-hover:underline">{d.title}</p>
                    <p className="max-w-[320px] truncate text-[12px] text-muted">{acc?.name}</p>
                  </td>
                  <td className="px-3">
                    <StageChip stage={d.stage} bp={bp} />
                  </td>
                  <td className="px-3">{owner && <span className="inline-flex items-center gap-1.5 text-ink-2"><Avatar user={owner} size="xs" /> {owner.first}</span>}</td>
                  <td className={cn("px-3 whitespace-nowrap", d.expectedCloseAt < now ? "text-danger" : "text-muted")}>{fmtDate(d.expectedCloseAt)}</td>
                  <td className="num px-3 text-right font-semibold">{inr(d.value, "compact")}</td>
                  <td className="num px-3 text-right text-muted">{inr(weighted(d), "compact")}</td>
                  <td className="pr-5 pl-3">{q ? <QuoteBadge q={q} /> : <Badge>None</Badge>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
