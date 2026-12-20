"use client";
/** Billing: GST invoices, money received, what's still owed and how old it is, and the export to Tally. */
import { motion } from "motion/react";
import { FileCode, ReceiptText, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { advancesHeld, ageing, invoiceRows, type InvoiceRow } from "@/domain/erp/selectors";
import { fmtDate, startOfMonth } from "@/domain/dates";
import { inr } from "@/domain/money";
import { cn } from "@/lib/cn";
import { useIntent, useNav } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { DocChip, TONE } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Empty, NumberRoll, RuleTip, Segmented } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card, CardHead, PageHeader } from "../../ui/Card";
import { Input } from "../../ui/Field";
import { OpsGate } from "./common";

type Filter = "open" | "overdue" | "paid" | "all";

export function BillingView() {
  return (
    <OpsGate>
      <Suspense fallback={null}>
        <BillingBody />
      </Suspense>
    </OpsGate>
  );
}

function BillingBody() {
  const data = useData();
  const now = useNow();
  const run = useIntent();
  const params = useSearchParams();
  const erp = data.erp!;
  const rows = useMemo(() => invoiceRows(data, now), [data, now]);
  const buckets = useMemo(() => ageing(rows), [rows]);
  const [filter, setFilter] = useState<Filter>(() => (params.get("f") === "overdue" ? "overdue" : "open"));
  const [q, setQ] = useState("");
  const toCollect = rows.reduce((s, r) => s + r.status.outstanding, 0);
  const overdue = rows.filter((r) => r.status.key === "overdue");
  const month = startOfMonth(now);
  const collected = erp.receipts.filter((r) => r.receivedAt >= month).reduce((s, r) => s + r.amount, 0);
  const unexported = erp.invoices.filter((i) => i.exportedAt === null).length;
  const match: Record<Filter, (r: InvoiceRow) => boolean> = {
    open: (r) => r.status.outstanding > 0,
    overdue: (r) => r.status.key === "overdue",
    paid: (r) => r.status.key === "paid",
    all: () => true,
  };
  const needle = q.trim().toLowerCase();
  const shown = rows.filter(match[filter]).filter((r) => !needle || r.inv.number.toLowerCase().includes(needle) || (r.account?.name.toLowerCase().includes(needle) ?? false));
  const maxBucket = Math.max(1, ...buckets.map((b) => b.amount));

  const cards = [
    { label: "To collect", value: toCollect, rule: "Invoiced and not yet received, all customers." },
    { label: "Overdue", value: overdue.reduce((s, r) => s + r.status.outstanding, 0), danger: true, rule: "Outstanding on invoices past their due date." },
    { label: "Advances held", value: advancesHeld(erp), rule: "Money received against orders, applied to their invoices at dispatch." },
    { label: "Collected this month", value: collected, rule: "Every receipt recorded since the 1st." },
  ];

  return (
    <div>
      <PageHeader
        title="Billing"
        sub="GST invoices are raised at dispatch; payments are matched to invoices or held as advances"
        actions={
          <Button variant="secondary" onClick={() => run({ type: "export-tally" })} disabled={!unexported}>
            <FileCode /> Export to Tally {unexported ? <Badge tone="violet">{unexported}</Badge> : null}
          </Button>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} className="px-4 py-3">
            <p className="flex items-center justify-between text-[12px] font-medium text-muted">
              {c.label} <RuleTip rule={c.rule} />
            </p>
            <NumberRoll value={c.value} kind="inr" className={cn("display mt-1 block text-[22px] font-semibold", c.danger && c.value > 0 ? "text-danger" : "text-ink")} />
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented
              id="inv-filter"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "open", label: "Outstanding", count: rows.filter(match.open).length },
                { value: "overdue", label: "Overdue", count: overdue.length },
                { value: "paid", label: "Paid" },
                { value: "all", label: "All" },
              ]}
            />
            <div className="relative ml-auto w-full sm:w-[240px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Invoice or customer" className="pl-9" aria-label="Search invoices" />
            </div>
          </div>
          <Card className="overflow-hidden">
            {shown.length === 0 ? (
              <Empty icon={<ReceiptText />} title="No invoices here" />
            ) : (
              <ul className="divide-y divide-line">
                {shown.slice(0, 60).map((r) => (
                  <InvoiceRowView key={r.inv.id} r={r} />
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHead title="Ageing" sub="Outstanding by days past due" action={<RuleTip rule="Each invoice's outstanding amount, bucketed by how many days past its due date it is today." />} />
            <ul className="space-y-2.5 px-5 pb-5">
              {buckets.map((b, i) => (
                <li key={b.key}>
                  <div className="flex items-baseline justify-between text-[12.5px]">
                    <span className="text-ink-2">{b.label}</span>
                    <span className="num font-medium text-ink">
                      {inr(b.amount, "compact")} <span className="text-muted">· {b.count}</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-3">
                    <motion.div
                      className={cn("h-full origin-left rounded-full", i === 0 ? "bg-[var(--viz-1)]" : i === 1 ? "bg-warn/70" : "bg-danger/80")}
                      style={{ width: `${(b.amount / maxBucket) * 100}%` }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.7, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHead title="Latest receipts" />
            <ul className="px-3 pb-3">
              {[...erp.receipts].sort((a, b) => b.receivedAt - a.receivedAt).slice(0, 7).map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-xl px-2 py-2 text-[12.5px]">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{data.accounts.find((a) => a.id === r.accountId)?.name}</span>
                    <span className="block truncate text-[11.5px] text-muted">
                      {r.number} · {r.mode} · {fmtDate(r.receivedAt)}
                    </span>
                  </span>
                  <span className="num font-semibold text-accent">{inr(r.amount, "compact")}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function InvoiceRowView({ r }: { r: InvoiceRow }) {
  const { openDoc } = useNav();
  const run = useIntent();
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => openDoc(r.inv.number)}
        onKeyDown={(e) => e.key === "Enter" && openDoc(r.inv.number)}
        className="grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 transition hover:bg-surface-2 md:grid-cols-[minmax(0,1.5fr)_120px_120px_auto]"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <DocChip number={r.inv.number} />
            <span className="truncate text-[13.5px] font-semibold text-ink">{r.account?.name}</span>
          </div>
          <p className="mt-0.5 truncate text-[12px] text-muted">
            Issued {fmtDate(r.inv.issuedAt)} · due {fmtDate(r.inv.dueAt)}
            {r.inv.exportedAt ? "" : " · not in Tally"}
          </p>
        </div>
        <div className="text-right md:text-left">
          <p className="num text-[13px] font-semibold text-ink">{inr(r.totals.grand, "compact")}</p>
          <p className="text-[11.5px] text-muted">{r.totals.igst ? "IGST" : "CGST + SGST"}</p>
        </div>
        <div className="hidden md:block">
          <p className={cn("num text-[13px] font-medium", r.status.outstanding ? "text-ink" : "text-muted")}>{inr(r.status.outstanding, "compact")}</p>
          <p className="text-[11.5px] text-muted">outstanding</p>
        </div>
        <div className="col-span-2 flex items-center justify-end gap-2 md:col-span-1">
          <Badge tone={TONE[r.status.tone === "neutral" ? "neutral" : r.status.tone]} dot>
            {r.status.label}
          </Badge>
          {r.status.outstanding > 0 && (
            <Button
              size="xs"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                run({ type: "record-payment", invoiceId: r.inv.id });
              }}
            >
              Record payment
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
