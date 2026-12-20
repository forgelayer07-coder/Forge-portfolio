"use client";
/** Purchase: what to buy (netted against orders and jobs), orders with suppliers, and goods received. */
import { PackageOpen, ShoppingCart } from "lucide-react";
import { useMemo, useState } from "react";
import { fmtDate, fmtTime, relDay } from "@/domain/dates";
import { inr, num } from "@/domain/money";
import { erpOf } from "@/domain/erp/config";
import { poView, suggestionGroups, type PoView } from "@/domain/erp/selectors";
import { cn } from "@/lib/cn";
import { useIntent, useNav } from "@/lib/hooks";
import { useActor, useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { DocChip, StatusBadge } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Empty, Meter, Segmented } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card, CardHead, PageHeader } from "../../ui/Card";
import { OpsGate } from "./common";

type Filter = "open" | "awaiting" | "closed" | "all";

export function PurchaseView() {
  return (
    <OpsGate>
      <PurchaseBody />
    </OpsGate>
  );
}

function PurchaseBody() {
  const data = useData();
  const now = useNow();
  const actor = useActor();
  const run = useIntent();
  const cfg = erpOf(data.workspace.industry)!;
  const groups = useMemo(() => suggestionGroups(data), [data]);
  const pos = useMemo(() => [...data.erp!.purchaseOrders].sort((a, b) => b.createdAt - a.createdAt).map((p) => poView(data, p, now)), [data, now]);
  const [filter, setFilter] = useState<Filter>("open");
  const shown = pos.filter((v) => filter === "all" || (filter === "closed" ? v.po.status === "closed" : v.po.status === filter));
  const grns = [...data.erp!.grns].sort((a, b) => b.receivedAt - a.receivedAt).slice(0, 8);

  return (
    <div>
      <PageHeader
        title="Purchase"
        sub={`What to buy is worked out from stock, open orders and planned jobs. Up to ${inr(cfg.purchaseLimit * 100, "compact")} the purchase officer decides; above it, the director.`}
        actions={
          <Button variant="primary" onClick={() => run({ type: "buy", itemIds: [] })}>
            <ShoppingCart /> New purchase order
          </Button>
        }
      />

      <Card>
        <CardHead title="To buy" sub={groups.length ? `${groups.length} supplier${groups.length === 1 ? "" : "s"} · ${groups.filter((g) => g.urgent).length} needed for orders or jobs` : "Nothing below its reorder level"} />
        {groups.length === 0 ? (
          <Empty icon={<ShoppingCart />} title="Stores are covered">Every item is above its reorder level and every job has its material.</Empty>
        ) : (
          <div className="grid gap-3 px-4 pb-4 md:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => (
              <div key={g.supplier.id} className={cn("flex flex-col rounded-2xl border p-3.5", g.urgent ? "border-warn/40 bg-warn-soft/30" : "border-line")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-ink">{g.supplier.name}</p>
                    <p className="text-[11.5px] text-muted">
                      {g.supplier.city} · {g.supplier.leadDays} days
                    </p>
                  </div>
                  {g.urgent ? <Badge tone="warn">Needed now</Badge> : <Badge tone="neutral">Restock</Badge>}
                </div>
                <ul className="mt-2.5 flex-1 space-y-1 text-[12.5px]">
                  {g.lines.map((l) => (
                    <li key={l.itemId} className="flex justify-between gap-2">
                      <span className="min-w-0 truncate text-ink-2">
                        {l.item.name}
                        <span className="block truncate text-[11px] text-muted">{l.reason}</span>
                      </span>
                      <span className="num shrink-0 font-medium">
                        {num(l.qty)} {l.item.unit}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <span className="text-[12px] text-muted">
                    ≈ <span className="num font-semibold text-ink">{inr(g.value, "compact")}</span>
                    {g.overLimit && actor.role !== "owner" && <span className="text-warn"> · needs approval</span>}
                  </span>
                  <Button size="xs" variant={g.urgent ? "primary" : "secondary"} onClick={() => run({ type: "buy", itemIds: g.lines.map((l) => l.itemId) })}>
                    Raise PO
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="mt-5 mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Purchase orders</h2>
        <Segmented
          id="po-filter"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "open", label: "Open", count: pos.filter((v) => v.po.status === "open").length },
            { value: "awaiting", label: "Awaiting approval", count: pos.filter((v) => v.po.status === "awaiting").length },
            { value: "closed", label: "Received" },
            { value: "all", label: "All" },
          ]}
        />
      </div>
      <Card className="overflow-hidden">
        {shown.length === 0 ? (
          <Empty icon={<PackageOpen />} title="No purchase orders here" />
        ) : (
          <ul className="divide-y divide-line">
            {shown.slice(0, 40).map((v) => (
              <PoRow key={v.po.id} v={v} now={now} />
            ))}
          </ul>
        )}
      </Card>

      {grns.length > 0 && (
        <Card className="mt-5">
          <CardHead icon={<PackageOpen />} title="Goods received" sub="Latest receipts at the dock" />
          <ul className="divide-y divide-line px-1 pb-2">
            {grns.map((g) => {
              const po = data.erp!.purchaseOrders.find((p) => p.id === g.poId)!;
              const sup = data.erp!.suppliers.find((s) => s.id === g.supplierId)!;
              return (
                <li key={g.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[12.5px]">
                  <span className="num font-mono text-[11.5px] text-ink-2">{g.number}</span>
                  <DocChip number={po.number} quiet />
                  <span className="min-w-0 flex-1 truncate text-ink-2">
                    {sup.name} · {g.lines.length} item{g.lines.length === 1 ? "" : "s"} · {g.supplierDoc}
                  </span>
                  <span className="text-muted">
                    {fmtDate(g.receivedAt)}, {fmtTime(g.receivedAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}

function PoRow({ v, now }: { v: PoView; now: number }) {
  const { openDoc } = useNav();
  const run = useIntent();
  const due = v.po.status === "open" && v.po.expectedAt <= now + 86_400_000;
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => openDoc(v.po.number)}
        onKeyDown={(e) => e.key === "Enter" && openDoc(v.po.number)}
        className="grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 transition hover:bg-surface-2 md:grid-cols-[minmax(0,1.6fr)_110px_minmax(0,1fr)_auto]"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <DocChip number={v.po.number} />
            <span className="truncate text-[13.5px] font-semibold text-ink">{v.supplier.name}</span>
          </div>
          <p className="mt-0.5 truncate text-[12px] text-muted">{v.lines.map((l) => `${num(l.line.qty)} × ${l.item.name}`).join(", ")}</p>
        </div>
        <div className="text-right md:text-left">
          <p className="num text-[13px] font-semibold text-ink">{inr(v.value, "compact")}</p>
          <p className={cn("text-[11.5px]", v.lateDays > 0 ? "font-medium text-warn" : "text-muted")}>{v.po.status === "open" ? `due ${relDay(v.po.expectedAt, now).toLowerCase()}` : fmtDate(v.po.createdAt)}</p>
        </div>
        <div className="col-span-2 min-w-0 md:col-span-1">
          <Meter value={v.ordered ? (v.received / v.ordered) * 100 : 0} tone="info" label="Received" />
          <p className="mt-1 text-[11px] text-muted">
            {num(v.received)} of {num(v.ordered)} received
          </p>
        </div>
        <div className="col-span-2 flex items-center justify-end gap-2 md:col-span-1">
          <StatusBadge s={v.status} />
          {due && (
            <Button
              size="xs"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                run({ type: "receive", poId: v.po.id });
              }}
            >
              Receive
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
