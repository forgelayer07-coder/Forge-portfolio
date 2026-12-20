"use client";
/** Quality: the inspection queue, and the record of every decision. Nothing reaches finished goods without a pass. */
import { ClipboardCheck } from "lucide-react";
import { useMemo } from "react";
import { fmtDate, relDay } from "@/domain/dates";
import { num, pct } from "@/domain/money";
import { qcRows } from "@/domain/erp/selectors";
import { useIntent, useNav } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { DocChip } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Empty, RuleTip } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card, CardHead, PageHeader } from "../../ui/Card";
import { OpsGate } from "./common";

export function QualityView() {
  return (
    <OpsGate need="make">
      <QualityBody />
    </OpsGate>
  );
}

function QualityBody() {
  const data = useData();
  const now = useNow();
  const run = useIntent();
  const { openDoc } = useNav();
  const { pending, decided } = useMemo(() => qcRows(data), [data]);
  // first-pass yield: work orders whose first inspection passed, of those inspected
  const firstTries = useMemo(() => {
    const first = new Map<string, string>();
    for (const r of [...decided].reverse()) if (!first.has(r.insp.woId)) first.set(r.insp.woId, r.insp.status);
    const n = first.size;
    return { n, passed: [...first.values()].filter((s) => s === "passed").length };
  }, [decided]);
  const rejected = decided.filter((r) => r.insp.status === "rejected").length;

  return (
    <div>
      <PageHeader title="Quality" sub="Final inspection: every check recorded, and a failed check never reaches finished goods" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className="px-4 py-3">
          <p className="text-[12px] font-medium text-muted">Waiting for inspection</p>
          <p className="display num mt-1 text-[22px] font-semibold text-hold">{pending.length}</p>
        </Card>
        <Card className="px-4 py-3">
          <p className="flex items-center justify-between text-[12px] font-medium text-muted">
            First-pass yield <RuleTip rule="Work orders whose first final inspection passed, out of all inspected. Rework counts against it." />
          </p>
          <p className="display num mt-1 text-[22px] font-semibold text-ink">{firstTries.n ? pct((firstTries.passed / firstTries.n) * 100, 0) : "—"}</p>
        </Card>
        <Card className="px-4 py-3">
          <p className="text-[12px] font-medium text-muted">Rejected (rework or scrap)</p>
          <p className="display num mt-1 text-[22px] font-semibold text-ink">{rejected}</p>
        </Card>
      </div>

      <Card>
        <CardHead icon={<ClipboardCheck />} title="Inspection queue" sub="Oldest first" />
        {pending.length === 0 ? (
          <Empty icon={<ClipboardCheck />} title="Nothing waiting">Batches appear here as they come off the last station.</Empty>
        ) : (
          <ul className="grid gap-3 px-4 pb-4 md:grid-cols-2">
            {pending.map((r) => (
              <li key={r.insp.id} className="rounded-2xl border border-hold/30 bg-hold-soft/40 p-4">
                <div className="flex items-center gap-2">
                  <DocChip number={r.insp.number} />
                  {r.wo && <DocChip number={r.wo.number} quiet />}
                  <span className="ml-auto text-[11.5px] text-muted">off the line {relDay(r.insp.createdAt, now).toLowerCase()}</span>
                </div>
                <p className="mt-2 text-[14px] font-semibold text-ink">
                  {num(r.insp.qty)} × {r.item.name}
                </p>
                <p className="text-[12px] text-muted">
                  {r.so ? `${r.so.number} for ${r.account?.name}` : "For stock"} · {r.insp.checks.length} checks
                </p>
                <Button size="sm" variant="primary" className="mt-3" onClick={() => run({ type: "inspect", inspectionId: r.insp.id })}>
                  <ClipboardCheck /> Inspect
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-5 overflow-x-auto">
        <CardHead title="Decisions" sub="Each with its readings, the inspector and the time" />
        <table className="w-full text-[12.5px]">
          <thead className="bg-surface-2 text-[11.5px] text-muted">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Inspection</th>
              <th className="px-4 py-2 text-left font-medium">Batch</th>
              <th className="px-4 py-2 text-left font-medium">Result</th>
              <th className="px-4 py-2 text-left font-medium">By</th>
              <th className="px-4 py-2 text-right font-medium">When</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {decided.slice(0, 30).map((r) => {
              const failed = r.insp.checks.filter((c) => c.result === "fail").map((c) => c.name);
              return (
                <tr key={r.insp.id} className="cursor-pointer hover:bg-surface-2" onClick={() => openDoc(r.insp.number)}>
                  <td className="px-4 py-2">
                    <DocChip number={r.insp.number} />
                  </td>
                  <td className="px-4 py-2">
                    {num(r.insp.qty)} × {r.item.name}
                  </td>
                  <td className="px-4 py-2">
                    {r.insp.status === "passed" ? <Badge tone="ok">Passed</Badge> : <Badge tone="danger" title={failed.join(", ")}>{r.insp.action === "scrap" ? "Scrapped" : "Rework"}: {failed[0]}</Badge>}
                  </td>
                  <td className="px-4 py-2 text-muted">{data.users.find((u) => u.id === r.insp.inspectorId)?.first ?? "—"}</td>
                  <td className="px-4 py-2 text-right whitespace-nowrap text-muted">{r.insp.decidedAt ? fmtDate(r.insp.decidedAt) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
