"use client";
/** Audit log: the append-only ledger. People and automations write to it; nothing is ever deleted, undo included. */
import { AnimatePresence, motion } from "motion/react";
import { Cpu, ScrollText, Search, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { fmtDate, fmtTime } from "@/domain/dates";
import { userOf } from "@/domain/selectors";
import type { Fact } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useNav } from "@/lib/hooks";
import { useBlueprint, useData } from "@/store/crm";
import { Avatar } from "../ui/Avatar";
import { Badge, type Tone } from "../ui/Badge";
import { Empty, Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, PageHeader } from "../ui/Card";
import { Input, Select } from "../ui/Field";

type Group = "all" | "deal" | "activity" | "quote" | "promise" | "ops" | "other";
const OPS = new Set(["so", "wo", "qc", "po", "grn", "stock", "ship", "invoice", "payment"]);
const groupOf = (f: Fact): Group => {
  const g = f.kind.split(".")[0];
  return g === "deal" || g === "activity" || g === "quote" || g === "promise" ? g : OPS.has(g) ? "ops" : "other";
};
const TONE: Record<Exclude<Group, "all">, Tone> = { deal: "info", activity: "neutral", quote: "violet", promise: "warn", ops: "accent", other: "neutral" };

/** Document number behind an operations ledger entry, to open its record */
function docOf(data: ReturnType<typeof useData>, f: Fact): string | null {
  const e = data.erp;
  if (!e) return null;
  const lists: Record<string, { id: string; number: string }[]> = {
    so: e.salesOrders, wo: e.workOrders, qc: e.inspections, po: e.purchaseOrders, grn: e.grns, stock: e.adjustments, shipment: e.shipments, invoice: e.invoices, payment: e.receipts,
  };
  return lists[f.entity]?.find((x) => x.id === f.entityId)?.number ?? null;
}
const PAGE = 60;

export function AuditView() {
  const data = useData();
  const bp = useBlueprint();
  const { openDeal, openDoc } = useNav();
  const v = bp.vocab;
  const [group, setGroup] = useState<Group>("all");
  const [who, setWho] = useState("all");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const all = useMemo(() => [...data.facts].sort((a, b) => b.at - a.at), [data.facts]);
  const rows = all
    .filter((f) => group === "all" || groupOf(f) === group)
    .filter((f) => who === "all" || f.actorId === who)
    .filter((f) => !q.trim() || f.summary.toLowerCase().includes(q.trim().toLowerCase()));
  const count = (g: Group) => all.filter((f) => groupOf(f) === g).length;
  const auto = all.filter((f) => f.actorId === "automation").length;

  return (
    <div>
      <PageHeader
        title="Audit log"
        sub={`${all.length} entries · ${auto} by automations · append-only: undo adds an entry, it never removes one`}
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <Segmented
            id="audit-group"
            value={group}
            onChange={(g) => {
              setGroup(g);
              setLimit(PAGE);
            }}
            className="max-w-full overflow-x-auto"
            options={[
              { value: "all", label: "All", count: all.length },
              { value: "deal", label: v.deals, count: count("deal") },
              { value: "activity", label: "Activities", count: count("activity") },
              { value: "quote", label: v.quotes, count: count("quote") },
              { value: "promise", label: "Promises", count: count("promise") },
              ...(data.erp ? [{ value: "ops" as Group, label: "Operations", count: count("ops") }] : []),
            ]}
          />
          <Select aria-label="Who" value={who} onChange={(e) => setWho(e.target.value)} className="h-8 w-auto min-w-[160px] text-[13px]">
            <option value="all">Everyone</option>
            <option value="automation">Automations</option>
            <option value="system">System</option>
            {data.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
            <Input aria-label="Search the log" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the log" className="h-8 pl-8 text-[13px]" />
          </div>
        </div>
        {rows.length === 0 ? (
          <Empty icon={<ScrollText />} title="No entries match" />
        ) : (
          <ul className="divide-y divide-line">
            <AnimatePresence initial={false}>
              {rows.slice(0, limit).map((f) => {
                const u = userOf(data, f.actorId);
                const g = groupOf(f);
                return (
                  <motion.li key={f.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-start gap-3 px-5 py-2.5 text-[13px]">
                    <span className="num w-[108px] shrink-0 pt-0.5 text-[12px] text-muted">
                      {fmtDate(f.at)}, {fmtTime(f.at)}
                    </span>
                    <span className="flex w-[130px] shrink-0 items-center gap-1.5 truncate pt-px text-[12.5px]">
                      {f.actorId === "automation" ? (
                        <>
                          <span className="grid size-5 place-items-center rounded-full bg-violet-soft text-violet">
                            <Zap className="size-3" />
                          </span>
                          <span className="text-violet">Automation</span>
                        </>
                      ) : u ? (
                        <>
                          <Avatar user={u} size="xs" />
                          <span className="truncate text-ink-2">{u.first}</span>
                        </>
                      ) : (
                        <>
                          <span className="grid size-5 place-items-center rounded-full bg-surface-3 text-muted">
                            <Cpu className="size-3" />
                          </span>
                          <span className="text-muted">System</span>
                        </>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-ink">{f.summary}</span>
                      {g === "ops" && docOf(data, f) ? (
                        <button onClick={() => openDoc(docOf(data, f)!)} className="ml-2 text-[12px] font-medium text-accent hover:underline">
                          Open
                        </button>
                      ) : (
                        f.dealId && (
                          <button onClick={() => openDeal(f.dealId!)} className="ml-2 text-[12px] font-medium text-accent hover:underline">
                            Open
                          </button>
                        )
                      )}
                    </span>
                    <Badge tone={g === "all" ? "neutral" : TONE[g]} className={cn("hidden shrink-0 font-mono text-[10.5px] sm:inline-flex")}>
                      {f.kind}
                    </Badge>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
        {rows.length > limit && (
          <div className="border-t border-line p-3 text-center">
            <Button variant="ghost" onClick={() => setLimit((n) => n + PAGE)}>
              Show {Math.min(PAGE, rows.length - limit)} more of {rows.length - limit}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
