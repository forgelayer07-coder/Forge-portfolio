"use client";
/**
 * Shop floor: the work-order board (drag a card to its next state, or use its menu), the stations with their stack
 * lights, and operator mode for a tablet at a station: one job, one big button, one step at a time.
 */
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { motion } from "motion/react";
import { Check, ClipboardCheck, Ellipsis, Factory, LayoutGrid, Monitor, Play, ShoppingCart, Tablet } from "lucide-react";
import { useMemo, useState } from "react";
import { completeStage, startWorkOrder } from "@/domain/erp/commands";
import { BOARD_COLUMNS, productionBoard, stationViews, type BoardColumn, type WoCard } from "@/domain/erp/selectors";
import { fmtDate } from "@/domain/dates";
import { num } from "@/domain/money";
import type { Id } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct, useIntent, useNav } from "@/lib/hooks";
import { shake as shakeAnim } from "@/lib/motion";
import { useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { DocChip } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Empty, Segmented } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card, PageHeader } from "../../ui/Card";
import { Select } from "../../ui/Field";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "../../ui/Menu";
import { OpsGate } from "./common";
import { StackLight } from "./Overview";

type Mode = "board" | "stations" | "operator";

export function ProductionView() {
  return (
    <OpsGate need="make">
      <ProductionBody />
    </OpsGate>
  );
}

function ProductionBody() {
  const data = useData();
  const now = useNow();
  const [mode, setMode] = useState<Mode>("board");
  const board = useMemo(() => productionBoard(data, now), [data, now]);
  const running = board.running.length;
  return (
    <div>
      <PageHeader
        title="Shop floor"
        sub={`${running} job${running === 1 ? "" : "s"} running · ${board.ready.length} ready to start · ${board.short.length} waiting for material · ${board.qc.length} at QC`}
        actions={
          <Segmented
            id="prod-mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "board", label: <><LayoutGrid /> Board</> },
              { value: "stations", label: <><Monitor /> Stations</> },
              { value: "operator", label: <><Tablet /> Operator</> },
            ]}
          />
        }
      />
      {mode === "board" && <Board board={board} />}
      {mode === "stations" && <Stations />}
      {mode === "operator" && <Operator />}
    </div>
  );
}

// ---------------------------------------------------------------- board

/** What a drop on each column means for a card in each state */
function dropAction(c: WoCard, to: BoardColumn): "start" | "stage" | "inspect" | "buy" | "same" | "invalid" {
  const from: BoardColumn = c.state === "rework" ? "running" : (c.state as BoardColumn);
  if (from === to) return "same";
  if (from === "ready" && to === "running") return "start";
  if (from === "short" && (to === "ready" || to === "running")) return "buy";
  if (from === "running" && to === "qc") return "stage";
  if (from === "qc" && to === "done") return "inspect";
  return "invalid";
}

function Board({ board }: { board: Record<BoardColumn, WoCard[]> }) {
  const act = useAct();
  const run = useIntent();
  const [active, setActive] = useState<WoCard | null>(null);
  const [shake, setShake] = useState<{ id: Id; n: number } | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] } }),
  );
  const all = BOARD_COLUMNS.flatMap((c) => board[c.key]);
  const onStart = (e: DragStartEvent) => setActive(all.find((c) => c.wo.id === e.active.id) ?? null);
  const onEnd = (e: DragEndEvent) => {
    const card = all.find((c) => c.wo.id === e.active.id);
    setActive(null);
    const to = e.over ? (String(e.over.id) as BoardColumn) : null;
    if (!card || !to) return;
    const a = dropAction(card, to);
    if (a === "same") return;
    if (a === "start") {
      if (!act(startWorkOrder, { woId: card.wo.id }).ok) setShake({ id: card.wo.id, n: Date.now() });
    } else if (a === "stage") {
      act(completeStage, { woId: card.wo.id });
    } else if (a === "inspect" && card.inspection) {
      run({ type: "inspect", inspectionId: card.inspection.id });
    } else if (a === "buy") {
      setShake({ id: card.wo.id, n: Date.now() });
      act(startWorkOrder, { woId: card.wo.id }); // the domain explains the shortage and offers the fix
    } else {
      setShake({ id: card.wo.id, n: Date.now() });
      useUi.getState().push({
        kind: "rule",
        title: "Jobs move one step at a time",
        detail: "Start a job when its material is ready, record each station as it's done, and QC decides when it's finished.",
        remedy: "Use the card's button or its menu for the next step.",
        duration: 7000,
      });
    }
  };
  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="scroll-fade-x -mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-2 sm:mx-0 sm:px-0 xl:grid xl:grid-cols-5 xl:overflow-visible">
        {BOARD_COLUMNS.map((col) => (
          <Column key={col.key} id={col.key} label={col.label} cards={board[col.key]} active={active} shake={shake} />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>{active ? <div className="dragging-card"><CardFace c={active} lifted /></div> : null}</DragOverlay>
    </DndContext>
  );
}

function Column({ id, label, cards, active, shake }: { id: BoardColumn; label: string; cards: WoCard[]; active: WoCard | null; shake: { id: Id; n: number } | null }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const verdict = active ? dropAction(active, id) : null;
  const ok = verdict === "start" || verdict === "stage" || verdict === "inspect";
  return (
    <section
      ref={setNodeRef}
      aria-label={`${label}, ${cards.length}`}
      className={cn(
        "flex w-[280px] shrink-0 snap-start flex-col rounded-2xl border bg-surface-2/60 p-2 transition-colors xl:w-auto",
        isOver && ok ? "border-[var(--viz-1)]/60 bg-accent-soft/50" : isOver && verdict !== "same" ? "border-warn/50 bg-warn-soft/40" : "border-line",
      )}
    >
      <header className="flex items-center justify-between px-2 pt-1 pb-2">
        <h2 className="text-[12.5px] font-semibold text-ink">{label}</h2>
        <span className="num rounded-full bg-surface px-2 text-[11.5px] font-medium text-muted">{cards.length}</span>
      </header>
      <ul className="flex min-h-[120px] flex-1 flex-col gap-2">
        {cards.length === 0 && <li className="grid flex-1 place-items-center rounded-xl border border-dashed border-line-2 px-3 py-6 text-center text-[12px] text-faint">Nothing here</li>}
        {cards.map((c) => (
          <DraggableCard key={c.wo.id} c={c} shakeKey={shake?.id === c.wo.id ? shake.n : 0} />
        ))}
      </ul>
    </section>
  );
}

function DraggableCard({ c, shakeKey }: { c: WoCard; shakeKey: number }) {
  const draggable = c.state !== "done";
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.wo.id, disabled: !draggable });
  return (
    <motion.li key={shakeKey} animate={shakeKey ? { x: [...shakeAnim.x], transition: shakeAnim.transition } : undefined} ref={setNodeRef} {...(draggable ? attributes : {})} {...(draggable ? listeners : {})} className={cn("outline-none", isDragging && "opacity-30")}>
      <CardFace c={c} />
    </motion.li>
  );
}

function CardFace({ c, lifted }: { c: WoCard; lifted?: boolean }) {
  const data = useData();
  const { openDoc } = useNav();
  const run = useIntent();
  const act = useAct();
  const stage = c.wo.stages[c.wo.stage];
  const primary =
    c.state === "ready" ? { label: "Start", icon: <Play />, go: () => act(startWorkOrder, { woId: c.wo.id }) }
      : c.state === "running" || c.state === "rework" ? { label: `${stage.name} done`, icon: <Check />, go: () => act(completeStage, { woId: c.wo.id }) }
        : c.state === "qc" && c.inspection ? { label: "Inspect", icon: <ClipboardCheck />, go: () => run({ type: "inspect", inspectionId: c.inspection!.id }) }
          : c.state === "short" ? { label: c.po ? `Open ${c.po.number}` : "Buy shortage", icon: <ShoppingCart />, go: () => run(c.po ? { type: "open-po", poId: c.po.id } : { type: "buy", itemIds: c.short.map((n) => n.itemId) }) }
            : null;
  return (
    <div
      onClick={() => !lifted && openDoc(c.wo.number)}
      className={cn(
        "group cursor-grab rounded-xl border bg-surface p-3 shadow-xs transition hover:border-line-2 hover:shadow-lift active:cursor-grabbing",
        c.state === "short" ? "border-warn/40" : c.state === "rework" ? "border-warn/50" : "border-line",
      )}
    >
      <div className="flex items-center gap-1.5">
        <DocChip number={c.wo.number} />
        {c.late && <Badge tone="warn">Late</Badge>}
        <span className="ml-auto" onClick={(e) => e.stopPropagation()}>
          <MoveMenu c={c} />
        </span>
      </div>
      <p className="mt-2 text-[13px] leading-snug font-semibold text-ink">
        {num(c.wo.qty)} × {c.item.name}
      </p>
      <p className="mt-0.5 truncate text-[11.5px] text-muted">{c.so ? `${c.so.number} · ${c.account?.name}` : "For stock"}</p>
      {(c.state === "running" || c.state === "rework") && (
        <div className="mt-2.5">
          <div className="flex gap-[3px]" aria-label={`Station ${c.wo.stage + 1} of ${c.wo.stages.length}`}>
            {c.wo.stages.map((s, k) => (
              <span key={s.name} className={cn("h-1.5 flex-1 rounded-full", s.doneAt ? "bg-[var(--viz-1)]" : k === c.wo.stage ? (c.state === "rework" ? "bg-warn" : "bg-brand") : "bg-surface-3")} />
            ))}
          </div>
          <p className="mt-1 text-[11.5px] text-ink-2">
            {c.state === "rework" ? "Rework at " : "At "}
            <span className="font-medium">{stage.name}</span> · {c.wo.stage + 1} of {c.wo.stages.length}
          </p>
        </div>
      )}
      {c.state === "short" && (
        <p className="mt-2 text-[11.5px] text-warn">
          Short: {c.short.map((n) => data.erp!.items.find((i) => i.id === n.itemId)?.name).join(", ")}
          {c.po ? ` · ${c.po.number} ${c.po.status === "awaiting" ? "awaiting approval" : "on order"}` : " · not ordered yet"}
        </p>
      )}
      {c.state === "ready" && <p className="mt-2 text-[11.5px] text-accent">Material reserved · first station {stage.name}</p>}
      {c.state === "qc" && <p className="mt-2 text-[11.5px] text-hold">{c.inspection?.number} waiting for the QC inspector</p>}
      {c.state === "done" && <p className="mt-2 text-[11.5px] text-muted">Finished {c.wo.finishedAt ? fmtDate(c.wo.finishedAt) : ""}{c.wo.reworks ? ` · reworked ${c.wo.reworks}×` : ""}</p>}
      {primary && !lifted && (
        <Button
          size="xs"
          variant={c.state === "short" ? "secondary" : "primary"}
          className="mt-2.5 w-full"
          onClick={(e) => {
            e.stopPropagation();
            primary.go();
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {primary.icon} {primary.label}
        </Button>
      )}
    </div>
  );
}

/** Keyboard and touch alternative to dragging (WCAG 2.5.7) */
function MoveMenu({ c }: { c: WoCard }) {
  const act = useAct();
  const run = useIntent();
  const { openDoc } = useNav();
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${c.wo.number}`} onPointerDown={(e) => e.stopPropagation()}>
          <Ellipsis />
        </Button>
      </MenuTrigger>
      <MenuContent>
        <MenuLabel>Move {c.wo.number}</MenuLabel>
        <MenuItem disabled={c.state !== "ready" && c.state !== "short"} onSelect={() => act(startWorkOrder, { woId: c.wo.id })}>
          Start (to In progress)
        </MenuItem>
        <MenuItem disabled={c.state !== "running" && c.state !== "rework"} onSelect={() => act(completeStage, { woId: c.wo.id })}>
          Record {c.wo.stages[c.wo.stage].name} done
        </MenuItem>
        <MenuItem disabled={c.state !== "qc" || !c.inspection} onSelect={() => c.inspection && run({ type: "inspect", inspectionId: c.inspection.id })}>
          Inspect (QC)
        </MenuItem>
        <MenuItem onSelect={() => openDoc(c.wo.number)}>Open work order</MenuItem>
      </MenuContent>
    </Menu>
  );
}

// ---------------------------------------------------------------- stations

function Stations() {
  const data = useData();
  const now = useNow();
  const act = useAct();
  const st = useMemo(() => stationViews(data, now), [data, now]);
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {st.map((s) => (
        <Card key={s.name} className={cn("p-4", s.state === "attention" && "border-warn/40")}>
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <StackLight state={s.state} /> {s.name}
            </h3>
            <Badge tone={s.state === "running" ? "accent" : s.state === "attention" ? "warn" : "neutral"}>{s.state === "running" ? "Running" : s.state === "attention" ? "Attention" : "Idle"}</Badge>
          </div>
          <p className="mt-1 text-[12px] text-muted">{s.note ?? "No job at this station"}</p>
          <ul className="mt-3 space-y-2">
            {s.jobs.map((j) => (
              <li key={j.wo.id} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2">
                <DocChip number={j.wo.number} />
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-2">{num(j.wo.qty)} × {j.item.name}</span>
                <Button size="xs" variant="primary" onClick={() => act(completeStage, { woId: j.wo.id })}>
                  Done
                </Button>
              </li>
            ))}
            {s.waiting.slice(0, 2).map((j) => (
              <li key={j.wo.id} className="flex items-center gap-2 rounded-xl border border-dashed border-line-2 px-3 py-2">
                <DocChip number={j.wo.number} quiet />
                <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{j.state === "ready" ? "Ready to start here" : "Waiting for material"}</span>
                {j.state === "ready" && (
                  <Button size="xs" variant="secondary" onClick={() => act(startWorkOrder, { woId: j.wo.id })}>
                    Start
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- operator mode (tablet at a station)

function Operator() {
  const data = useData();
  const now = useNow();
  const act = useAct();
  const st = useMemo(() => stationViews(data, now), [data, now]);
  const [station, setStation] = useState(() => st.find((s) => s.jobs.length)?.name ?? st[0]?.name ?? "");
  const s = st.find((x) => x.name === station) ?? st[0];
  if (!s) return <Empty icon={<Factory />} title="No stations" />;
  const job = s.jobs[0];
  const next = s.waiting.find((w) => w.state === "ready");
  return (
    <div className="mx-auto max-w-[640px]">
      <div className="mb-3 flex items-center gap-3">
        <Select value={s.name} onChange={(e) => setStation(e.target.value)} aria-label="Station" className="h-11 text-[15px]">
          {st.map((x) => (
            <option key={x.name} value={x.name}>
              {x.name} {x.jobs.length ? `· ${x.jobs.length} running` : ""}
            </option>
          ))}
        </Select>
        <span className="flex shrink-0 items-center gap-2 text-[13px] font-medium text-ink-2">
          <StackLight state={s.state} /> {s.state === "running" ? "Running" : s.state === "attention" ? "Attention" : "Idle"}
        </span>
      </div>
      <Card className="p-6">
        {job ? (
          <>
            <p className="text-[13px] text-muted">
              {job.wo.number} · {job.so ? `${job.so.number} for ${job.account?.name}` : "for stock"}
            </p>
            <p className="display mt-1 text-[26px] leading-tight font-semibold text-ink">
              {num(job.wo.qty)} × {job.item.name}
            </p>
            <p className="mt-3 text-[16px] text-ink-2">
              Station {job.wo.stage + 1} of {job.wo.stages.length}: <span className="font-semibold text-ink">{job.wo.stages[job.wo.stage].name}</span>
              {job.state === "rework" && <Badge tone="warn" className="ml-2">Rework</Badge>}
            </p>
            <Button variant="primary" className="mt-6 h-16 w-full rounded-2xl text-[18px]" onClick={() => act(completeStage, { woId: job.wo.id })}>
              <Check className="size-6" /> {job.wo.stages[job.wo.stage].name} done
            </Button>
            <p className="mt-4 text-[13px] text-muted">
              Next: {job.wo.stage < job.wo.stages.length - 1 ? job.wo.stages[job.wo.stage + 1].name : "final inspection by QC"}
            </p>
          </>
        ) : next ? (
          <>
            <p className="text-[13px] text-muted">Nothing running at {s.name}</p>
            <p className="display mt-1 text-[22px] font-semibold text-ink">
              Next job: {next.wo.number}, {num(next.wo.qty)} × {next.item.name}
            </p>
            <Button variant="primary" className="mt-6 h-16 w-full rounded-2xl text-[18px]" onClick={() => act(startWorkOrder, { woId: next.wo.id })}>
              <Play className="size-6" /> Start {next.wo.number}
            </Button>
          </>
        ) : (
          <Empty icon={<Factory />} title={`Nothing at ${s.name} right now`}>
            {s.note ?? "Jobs appear here when they reach this station."}
          </Empty>
        )}
      </Card>
      <p className="mt-3 text-center text-[12px] text-muted">Big buttons for gloves and tablets. Every tap is recorded with the time and who did it.</p>
    </div>
  );
}
