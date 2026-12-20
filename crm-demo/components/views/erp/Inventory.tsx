"use client";
/** Stores: what is on hand, what is reserved, what is short, and the ledger behind every number. */
import { Boxes, Search, SlidersHorizontal } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { fmtDate, fmtTime } from "@/domain/dates";
import { inr, num } from "@/domain/money";
import { STOCK_STATUS, stockRows, type StockRow } from "@/domain/erp/selectors";
import { cn } from "@/lib/cn";
import { useIntent, useNav } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { DocChip, StatusBadge, StockBar } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Empty, NumberRoll, Segmented, Tabs } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card, PageHeader } from "../../ui/Card";
import { Input } from "../../ui/Field";
import { OpsGate } from "./common";

type Filter = "all" | "short" | "low" | "make" | "buy" | "material";
const MOVE = { opening: "Opening stock", receipt: "Received", issue: "Issued to job", output: "Off the line", transfer: "Transfer", rework: "To rework", dispatch: "Dispatched", adjust: "Correction" } as const;

export function InventoryView() {
  return (
    <OpsGate>
      <Suspense fallback={null}>
        <InventoryBody />
      </Suspense>
    </OpsGate>
  );
}

function InventoryBody() {
  const data = useData();
  const params = useSearchParams();
  const erp = data.erp!;
  const rows = useMemo(() => stockRows(erp), [erp]);
  const [tab, setTab] = useState<"items" | "ledger" | "corrections">("items");
  const [filter, setFilter] = useState<Filter>(() => (params.get("f") === "short" ? "short" : params.get("f") === "low" ? "low" : "all"));
  const [q, setQ] = useState("");
  const kinds = new Set(erp.items.map((i) => i.kind));
  const match: Record<Filter, (r: StockRow) => boolean> = {
    all: () => true,
    short: (r) => r.status === "short",
    low: (r) => r.status === "low",
    make: (r) => r.item.kind === "make",
    buy: (r) => r.item.kind === "buy",
    material: (r) => r.item.kind === "material",
  };
  const needle = q.trim().toLowerCase();
  const shown = rows.filter(match[filter]).filter((r) => !needle || r.item.name.toLowerCase().includes(needle) || r.item.code.toLowerCase().includes(needle) || r.item.category.toLowerCase().includes(needle));
  const pending = erp.adjustments.filter((a) => a.status === "pending").length;
  const summary = [
    { label: "Stock value", value: rows.reduce((s, r) => s + r.value, 0), kind: "inr" as const },
    { label: "Short", value: rows.filter((r) => r.status === "short").length, tone: "text-danger" },
    { label: "Below reorder level", value: rows.filter((r) => r.status === "low").length, tone: "text-warn" },
    { label: "Units in QC hold", value: rows.reduce((s, r) => s + r.qcHold, 0), tone: "text-hold" },
  ];

  return (
    <div>
      <PageHeader title="Stores" sub="On hand is never typed in: every number is the sum of its stock movements" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[12px] font-medium text-muted">{s.label}</p>
            <NumberRoll value={s.value} kind={s.kind === "inr" ? "inr" : "num"} className={cn("display mt-1 block text-[22px] font-semibold", s.value > 0 && s.tone ? s.tone : "text-ink")} />
          </Card>
        ))}
      </div>
      <Tabs
        id="inv-tab"
        value={tab}
        onChange={setTab}
        options={[
          { value: "items", label: "Items", count: rows.length },
          { value: "ledger", label: "Stock ledger", count: erp.movements.length },
          { value: "corrections", label: "Corrections", count: pending || undefined },
        ]}
      />
      {tab === "items" && (
        <>
          <div className="mt-4 mb-3 flex flex-wrap items-center gap-2">
            <Segmented
              id="inv-filter"
              value={filter}
              onChange={setFilter}
              className="max-w-full overflow-x-auto"
              options={[
                { value: "all" as Filter, label: "All" },
                { value: "short" as Filter, label: "Short", count: rows.filter(match.short).length },
                { value: "low" as Filter, label: "Low", count: rows.filter(match.low).length },
                ...(kinds.has("make") ? [{ value: "make" as Filter, label: "Made here" }] : []),
                { value: "buy" as Filter, label: kinds.has("make") ? "Bought out" : "Products" },
                ...(kinds.has("material") ? [{ value: "material" as Filter, label: "Materials" }] : []),
              ]}
            />
            <div className="relative ml-auto w-full sm:w-[260px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item, code or category" className="pl-9" aria-label="Search items" />
            </div>
          </div>
          <Card className="overflow-hidden">
            {shown.length === 0 ? (
              <Empty icon={<Boxes />} title="No items here" />
            ) : (
              <ul className="divide-y divide-line">
                <li aria-hidden className="hidden grid-cols-[minmax(0,1.5fr)_110px_minmax(0,1.4fr)_90px_120px] gap-x-4 bg-surface-2 px-4 py-2 text-[11.5px] font-medium text-muted md:grid">
                  <span>Item</span>
                  <span>Available</span>
                  <span>On hand: free · reserved · QC hold</span>
                  <span className="text-right">Coming</span>
                  <span className="text-right">Status · value</span>
                </li>
                {shown.map((r) => (
                  <ItemRow key={r.item.id} r={r} />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      {tab === "ledger" && <Ledger />}
      {tab === "corrections" && <Corrections />}
    </div>
  );
}

function ItemRow({ r }: { r: StockRow }) {
  const { openItem } = useNav();
  return (
    <li>
      <button
        onClick={() => openItem(r.item.code)}
        className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition hover:bg-surface-2 md:grid-cols-[minmax(0,1.5fr)_110px_minmax(0,1.4fr)_90px_120px]"
      >
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold text-ink">{r.item.name}</span>
          <span className="block truncate text-[12px] text-muted">
            <span className="font-mono">{r.item.code}</span> · {r.item.category}
          </span>
        </span>
        <span className="text-right md:text-left">
          <span className="num block text-[14px] font-semibold text-ink">{num(r.available)}</span>
          <span className="block text-[11.5px] text-muted">{r.item.unit}</span>
        </span>
        <span className="col-span-2 min-w-0 md:col-span-1">
          <StockBar free={r.free} reserved={r.reserved} qcHold={r.qcHold} unit={r.item.unit} />
        </span>
        <span className="hidden text-right text-[12px] text-muted md:block">{r.onOrder ? <>+{num(r.onOrder)} on order</> : r.inProduction ? <>{num(r.inProduction)} in making</> : "—"}</span>
        <span className="hidden flex-col items-end gap-1 md:flex">
          <StatusBadge s={STOCK_STATUS[r.status]} />
          <span className="num text-[11.5px] text-muted">{inr(r.value, "compact")}</span>
        </span>
      </button>
    </li>
  );
}

function Ledger() {
  const data = useData();
  const erp = data.erp!;
  const moves = useMemo(() => [...erp.movements].filter((m) => m.kind !== "opening").sort((a, b) => b.at - a.at).slice(0, 120), [erp.movements]);
  return (
    <Card className="mt-4 overflow-x-auto">
      <table className="w-full text-[12.5px]">
        <thead className="bg-surface-2 text-[11.5px] text-muted">
          <tr>
            <th className="px-4 py-2 text-left font-medium">When</th>
            <th className="px-4 py-2 text-left font-medium">Item</th>
            <th className="px-4 py-2 text-left font-medium">Movement</th>
            <th className="px-4 py-2 text-left font-medium">Godown</th>
            <th className="px-4 py-2 text-right font-medium">Qty</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {moves.map((m) => {
            const item = erp.items.find((i) => i.id === m.itemId)!;
            return (
              <tr key={m.id}>
                <td className="px-4 py-2 whitespace-nowrap text-muted">
                  {fmtDate(m.at)}, {fmtTime(m.at)}
                </td>
                <td className="px-4 py-2">{item.name}</td>
                <td className="px-4 py-2">
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    {MOVE[m.kind]} {/^(SO|WO|PO|GRN|QC|SH|ADJ)-/.test(m.ref) && <DocChip number={m.ref} quiet />}
                  </span>
                </td>
                <td className="px-4 py-2 text-muted">{m.godown}</td>
                <td className={cn("num px-4 py-2 text-right font-medium", m.qty < 0 ? "text-danger" : "text-accent")}>{m.qty > 0 ? `+${num(m.qty)}` : num(m.qty)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function Corrections() {
  const data = useData();
  const run = useIntent();
  const erp = data.erp!;
  const list = [...erp.adjustments].sort((a, b) => b.requestedAt - a.requestedAt);
  if (!list.length) return <Empty icon={<SlidersHorizontal />} title="No corrections yet" className="mt-4" />;
  return (
    <Card className="mt-4">
      <ul className="divide-y divide-line">
        {list.map((a) => {
          const item = erp.items.find((i) => i.id === a.itemId)!;
          const who = data.users.find((u) => u.id === a.requestedBy);
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="num font-mono text-[11.5px] text-ink-2">{a.number}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-ink">
                  <span className="num">{a.qty > 0 ? `+${a.qty}` : a.qty}</span> {item.name}
                </span>
                <span className="block truncate text-[12px] text-muted">
                  “{a.reason}” · {who?.first}, {fmtDate(a.requestedAt)}
                </span>
              </span>
              {a.status === "pending" ? (
                <Button size="xs" variant="secondary" onClick={() => run({ type: "decide-adjustment", adjustmentId: a.id })}>
                  Review
                </Button>
              ) : (
                <Badge tone={a.status === "approved" ? "ok" : "danger"}>{a.status}</Badge>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
