"use client";
import { motion } from "motion/react";
import { Check, ClipboardCheck, Cog, Play, ShoppingCart, X } from "lucide-react";
import { useMemo, useState } from "react";
import { completeStage, decideInspection, startWorkOrder } from "@/domain/erp/commands";
import { erpOf } from "@/domain/erp/config";
import { WO_STATE, woCard } from "@/domain/erp/selectors";
import { fmtDate, fmtTime, relDay } from "@/domain/dates";
import { num } from "@/domain/money";
import { cn } from "@/lib/cn";
import { useAct, useIntent } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { DocChip, StatusBadge } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Input, Select, Textarea } from "../../ui/Field";
import { Section } from "../bits";
import { Facts, MiniTable, NotFound, PanelShell, Timeline } from "./panelBits";

export function WorkOrderPanel({ id }: { id: string }) {
  const data = useData();
  const now = useNow();
  const act = useAct();
  const run = useIntent();
  const c = useMemo(() => {
    const wo = data.erp?.workOrders.find((w) => w.id === id);
    return wo ? woCard(data, wo, now) : null;
  }, [data, id, now]);
  if (!c) return <NotFound what="Work order" />;
  const erp = data.erp!;
  const { wo } = c;
  const issues = erp.movements.filter((m) => m.docId === wo.id).sort((a, b) => a.at - b.at);
  const inspections = erp.inspections.filter((i) => i.woId === wo.id);
  const stage = wo.stages[wo.stage];

  return (
    <PanelShell
      icon={<Cog />}
      eyebrow={
        <span className="flex items-center gap-2">
          Work order <span className="font-mono text-ink-2">{wo.number}</span>
        </span>
      }
      title={`${num(wo.qty)} × ${c.item.name}`}
      sub={c.so ? <span className="flex items-center gap-2">For <DocChip number={c.so.number} /> {c.account?.name}</span> : "For stock"}
      badges={
        <>
          <StatusBadge s={WO_STATE[c.state]} />
          {c.late && <Badge tone="warn">Behind plan</Badge>}
          {wo.reworks > 0 && <Badge tone="warn">Reworked {wo.reworks}×</Badge>}
          {wo.scrapped > 0 && <Badge tone="danger">{wo.scrapped} scrapped</Badge>}
        </>
      }
    >
      <Facts
        className="mt-4"
        items={[
          ["Planned start", fmtDate(wo.plannedStartAt)],
          ["Due", <span key="d" className={cn(c.late && "text-warn")}>{fmtDate(wo.dueAt)}</span>],
          ["Started", wo.startedAt ? fmtDate(wo.startedAt) : "Not yet"],
        ]}
      />

      <div className="mt-4 flex flex-wrap gap-2">
        {wo.status === "planned" && (
          <Button variant="primary" onClick={() => act(startWorkOrder, { woId: wo.id })}>
            <Play /> Start {wo.number}
          </Button>
        )}
        {wo.status === "in_progress" && (
          <Button variant="primary" onClick={() => act(completeStage, { woId: wo.id })}>
            <Check /> {stage.name} done
          </Button>
        )}
        {wo.status === "qc" && c.inspection && (
          <Button variant="primary" onClick={() => run({ type: "inspect", inspectionId: c.inspection!.id })}>
            <ClipboardCheck /> Inspect {c.inspection.number}
          </Button>
        )}
        {c.short.length > 0 && (
          <Button variant="secondary" onClick={() => run(c.po ? { type: "open-po", poId: c.po.id } : { type: "buy", itemIds: c.short.map((n) => n.itemId) })}>
            <ShoppingCart /> {c.po ? `Open ${c.po.number}` : "Buy the shortage"}
          </Button>
        )}
      </div>

      <Section title="Route">
        <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${wo.stages.length}, minmax(0, 1fr))` }}>
          {wo.stages.map((s, k) => {
            const state = s.doneAt ? "done" : wo.status === "in_progress" && k === wo.stage ? "current" : "todo";
            return (
              <li key={s.name} className="min-w-0">
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <motion.div
                    className={cn("h-full origin-left rounded-full", state === "done" ? "bg-[var(--viz-1)]" : state === "current" ? (wo.reworks ? "bg-warn" : "bg-brand") : "")}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: state === "todo" ? 0 : 1 }}
                    transition={{ duration: 0.5, delay: k * 0.05 }}
                  />
                </div>
                <p className={cn("mt-1.5 truncate text-[11.5px] font-medium", state === "todo" ? "text-muted" : "text-ink")}>{s.name}</p>
                <p className="truncate text-[11px] text-muted">{s.doneAt ? fmtDate(s.doneAt) : state === "current" ? "now" : `${s.days} day${s.days > 1 ? "s" : ""}`}</p>
              </li>
            );
          })}
        </ol>
      </Section>

      <Section title={wo.status === "planned" ? "Material check" : "Materials"}>
        <MiniTable
          head={["Material", "Needed", wo.status === "planned" ? "Reserved" : "Issued", "In stores"]}
          rows={c.needs.map((n) => {
            const item = erp.items.find((i) => i.id === n.itemId)!;
            return [
              <span key="n" className="block min-w-[150px]">
                <span className={cn("block font-medium", n.short > 0 ? "text-warn" : "text-ink")}>{item.name}</span>
                {n.short > 0 && <span className="text-[11.5px] text-warn">Short {num(n.short)} {item.unit.toLowerCase()}</span>}
              </span>,
              `${num(n.required)} ${item.unit}`,
              num(n.allocated),
              num(n.onHand),
            ];
          })}
        />
      </Section>

      {inspections.length > 0 && (
        <Section title="Inspections">
          <ul className="space-y-1.5">
            {inspections.map((i) => (
              <li key={i.id} className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2">
                <DocChip number={i.number} />
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-2">{i.status === "pending" ? `Waiting since ${relDay(i.createdAt, now).toLowerCase()}` : `${i.status === "passed" ? "Passed" : `Rejected (${i.action})`} ${fmtDate(i.decidedAt!)}`}</span>
                <Badge tone={i.status === "passed" ? "ok" : i.status === "pending" ? "hold" : "danger"}>{i.status}</Badge>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {issues.length > 0 && (
        <Section title="Stock movements">
          <MiniTable
            head={["When", "What", "Qty"]}
            rows={issues.map((m) => [
              <span key="w" className="text-muted">{fmtDate(m.at)}, {fmtTime(m.at)}</span>,
              `${m.kind === "issue" ? "Issued" : m.kind === "output" ? "Off the line" : m.kind}: ${erp.items.find((i) => i.id === m.itemId)?.name}`,
              <span key="q" className={m.qty < 0 ? "text-danger" : "text-accent"}>{m.qty > 0 ? `+${num(m.qty)}` : num(m.qty)}</span>,
            ])}
          />
        </Section>
      )}

      <Timeline ids={[wo.id, ...inspections.map((i) => i.id)]} />
    </PanelShell>
  );
}

// ---------------------------------------------------------------- inspection

type Result = { result: "pass" | "fail" | null; reading: string };

export function InspectionPanel({ id }: { id: string }) {
  const data = useData();
  const insp = data.erp?.inspections.find((i) => i.id === id);
  if (!insp) return <NotFound what="Inspection" />;
  return <InspectionBody key={insp.id + insp.status} id={id} />;
}

function InspectionBody({ id }: { id: string }) {
  const data = useData();
  const now = useNow();
  const act = useAct();
  const erp = data.erp!;
  const insp = erp.inspections.find((i) => i.id === id)!;
  const wo = erp.workOrders.find((w) => w.id === insp.woId);
  const so = wo?.soId ? erp.salesOrders.find((s) => s.id === wo.soId) : undefined;
  const item = erp.items.find((i) => i.id === insp.itemId)!;
  const bom = erp.boms.find((b) => b.itemId === insp.itemId);
  const typical = bom ? (erpOf(data.workspace.industry)?.routes[bom.route]?.checks ?? []) : [];
  const [rows, setRows] = useState<Result[]>(() => insp.checks.map((c) => ({ result: c.result, reading: c.reading })));
  const [note, setNote] = useState(insp.note);
  const [back, setBack] = useState(String(Math.max(0, (wo?.stages.length ?? 1) - 2)));
  const failed = rows.some((r) => r.result === "fail");
  const complete = rows.every((r) => r.result !== null);
  const pending = insp.status === "pending";
  const set = (k: number, patch: Partial<Result>) => setRows((rs) => rs.map((r, i) => (i === k ? { ...r, ...patch } : r)));
  const decide = (decision: "pass" | "rework" | "scrap") =>
    act(decideInspection, {
      inspectionId: insp.id,
      results: rows.map((r) => ({ result: r.result ?? "pass", reading: r.reading })),
      decision,
      reworkStage: decision === "rework" ? Number(back) : undefined,
      note,
    });

  return (
    <PanelShell
      icon={<ClipboardCheck />}
      eyebrow={
        <span className="flex items-center gap-2">
          Final inspection <span className="font-mono text-ink-2">{insp.number}</span>
        </span>
      }
      title={`${num(insp.qty)} × ${item.name}`}
      sub={
        <span className="flex flex-wrap items-center gap-2">
          {wo && <DocChip number={wo.number} />}
          {so && <DocChip number={so.number} />}
          <span>Off the line {relDay(insp.createdAt, now).toLowerCase()}, {fmtTime(insp.createdAt)}</span>
        </span>
      }
      badges={<Badge tone={insp.status === "passed" ? "ok" : pending ? "hold" : "danger"} dot>{pending ? "Waiting for QC" : insp.status === "passed" ? "Passed" : `Rejected: ${insp.action}`}</Badge>}
    >
      {pending && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-hold-soft px-4 py-3 text-[12.5px] text-hold">
          <span>Record every check. A batch with a failed check never reaches finished goods.</span>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => setRows(insp.checks.map((c, k) => ({ result: "pass", reading: rows[k].reading || typical[k]?.reading || "OK" })))}
          >
            All passed
          </Button>
        </div>
      )}
      <Section title="Checks">
        <ul className="space-y-2">
          {insp.checks.map((c, k) => (
            <li key={c.name} className={cn("rounded-2xl border p-3", rows[k].result === "fail" ? "border-danger/40 bg-danger-soft/40" : "border-line")}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-ink">{c.name}</p>
                  <p className="text-[11.5px] text-muted">Spec: {c.spec}</p>
                </div>
                {pending ? (
                  <div className="flex shrink-0 gap-1" role="group" aria-label={`${c.name} result`}>
                    <Button size="sm" variant={rows[k].result === "pass" ? "primary" : "secondary"} aria-pressed={rows[k].result === "pass"} onClick={() => set(k, { result: "pass", reading: rows[k].reading || typical[k]?.reading || "" })}>
                      <Check /> Pass
                    </Button>
                    <Button size="sm" variant={rows[k].result === "fail" ? "danger" : "secondary"} aria-pressed={rows[k].result === "fail"} onClick={() => set(k, { result: "fail" })}>
                      <X /> Fail
                    </Button>
                  </div>
                ) : (
                  <Badge tone={c.result === "pass" ? "ok" : "danger"}>{c.result}</Badge>
                )}
              </div>
              {pending ? (
                <Input className="mt-2 h-8" placeholder={typical[k] ? `Reading, e.g. ${typical[k].reading}` : "Reading"} value={rows[k].reading} onChange={(e) => set(k, { reading: e.target.value })} aria-label={`${c.name} reading`} />
              ) : (
                c.reading && <p className="mt-1 text-[12px] text-ink-2">Reading: {c.reading}</p>
              )}
            </li>
          ))}
        </ul>
      </Section>
      {pending ? (
        <Section title="Decision">
          <Textarea placeholder="Note for the record (what failed, what to fix)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={!complete} onClick={() => decide("pass")}>
              <Check /> Pass to finished goods
            </Button>
            {wo && (
              <span className="flex items-center gap-1.5">
                <Select className="h-9 w-[170px]" value={back} onChange={(e) => setBack(e.target.value)} aria-label="Send back to station">
                  {wo.stages.map((s, k) => (
                    <option key={s.name} value={k}>
                      Back to {s.name}
                    </option>
                  ))}
                </Select>
                <Button variant="secondary" disabled={!failed} onClick={() => decide("rework")}>
                  Rework
                </Button>
              </span>
            )}
            <Button variant="ghost" disabled={!failed} onClick={() => decide("scrap")} className="text-danger">
              Scrap
            </Button>
          </div>
          {!complete && <p className="mt-2 text-[12px] text-muted">Mark every check pass or fail to decide.</p>}
        </Section>
      ) : (
        insp.note && <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">{insp.note}</p>
      )}
      <Timeline ids={[insp.id]} />
    </PanelShell>
  );
}
