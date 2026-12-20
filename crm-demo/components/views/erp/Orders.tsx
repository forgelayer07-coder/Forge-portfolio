"use client";
/** Sales orders: every order with its tracker, its promise date and what happens next. */
import { Search, ShoppingBag } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { fmtDate } from "@/domain/dates";
import { inr } from "@/domain/money";
import { orderViews, type OrderView } from "@/domain/erp/selectors";
import { cn } from "@/lib/cn";
import { useIntent, useNav } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { DocChip, OrderTracker, StatusBadge } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Empty, Segmented } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card, PageHeader } from "../../ui/Card";
import { Input } from "../../ui/Field";
import { OpsKpis } from "./Overview";
import { OpsGate } from "./common";

type Filter = "flight" | "late" | "hold" | "done" | "cancelled" | "all";

export function OrdersView() {
  return (
    <OpsGate>
      <Suspense fallback={null}>
        <OrdersBody />
      </Suspense>
    </OpsGate>
  );
}

function OrdersBody() {
  const data = useData();
  const now = useNow();
  const params = useSearchParams();
  const [filter, setFilter] = useState<Filter>(() => (["late", "hold", "done", "cancelled", "all"].includes(params.get("f") ?? "") ? (params.get("f") as Filter) : "flight"));
  const [q, setQ] = useState("");
  const all = useMemo(() => orderViews(data, now), [data, now]);
  const match: Record<Filter, (v: OrderView) => boolean> = {
    flight: (v) => v.so.status === "open" && !!v.current,
    late: (v) => v.late,
    hold: (v) => !!v.hold && v.shipments.some((s) => s.status === "packed"),
    done: (v) => v.so.status === "open" && !v.current,
    cancelled: (v) => v.so.status === "cancelled",
    all: () => true,
  };
  const needle = q.trim().toLowerCase();
  const rows = all.filter(match[filter]).filter((v) => !needle || v.so.number.toLowerCase().includes(needle) || (v.account?.name.toLowerCase().includes(needle) ?? false) || v.so.lines.some((l) => l.name.toLowerCase().includes(needle)));
  const count = (f: Filter) => all.filter(match[f]).length;

  return (
    <div>
      <PageHeader title="Sales orders" sub="Won deals and repeat orders, followed from confirmation to cash" />
      <OpsKpis />
      <div className="mt-5 mb-3 flex flex-wrap items-center gap-2">
        <Segmented
          id="so-filter"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "flight", label: "In flight", count: count("flight") },
            { value: "late", label: "Late", count: count("late") },
            { value: "hold", label: "On hold", count: count("hold") },
            { value: "done", label: "Completed", count: count("done") },
            { value: "cancelled", label: "Cancelled", count: count("cancelled") },
          ]}
          className="max-w-full overflow-x-auto"
        />
        <div className="relative ml-auto w-full sm:w-[260px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order, customer or item" className="pl-9" aria-label="Search orders" />
        </div>
      </div>
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <Empty icon={<ShoppingBag />} title="No orders here">
            {filter === "late" ? "Every open order is on track." : "Try another filter or search."}
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((v) => (
              <OrderRow key={v.so.id} v={v} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function OrderRow({ v }: { v: OrderView }) {
  const { openDoc } = useNav();
  const run = useIntent();
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => openDoc(v.so.number)}
        onKeyDown={(e) => e.key === "Enter" && openDoc(v.so.number)}
        className="grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 transition hover:bg-surface-2 md:grid-cols-[minmax(0,1.6fr)_110px_minmax(0,1.3fr)_minmax(0,1fr)]"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <DocChip number={v.so.number} />
            <span className="truncate text-[13.5px] font-semibold text-ink">{v.account?.name}</span>
          </div>
          <p className="mt-0.5 truncate text-[12px] text-muted">
            {v.so.lines.filter((l) => l.qty > 0).slice(0, 2).map((l) => `${l.qty} × ${l.name}`).join(", ")}
            {v.so.lines.length > 2 ? ` +${v.so.lines.length - 2}` : ""}
          </p>
        </div>
        <div className="text-right md:text-left">
          <p className="num text-[13px] font-semibold text-ink">{inr(v.total.grand, "compact")}</p>
          <p className={cn("text-[11.5px]", v.late ? "font-medium text-warn" : "text-muted")}>{v.late ? `${v.lateDays}d late` : `by ${fmtDate(v.so.promisedAt)}`}</p>
        </div>
        <div className="col-span-2 min-w-0 md:col-span-1">{v.so.status === "cancelled" ? <Badge>Cancelled</Badge> : <OrderTracker steps={v.steps} variant="compact" />}</div>
        <div className="col-span-2 flex items-center justify-between gap-2 md:col-span-1 md:justify-end">
          <StatusBadge s={v.status} />
          {v.next && v.next.role !== null && (
            <Button
              size="xs"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                run(v.next!.intent);
              }}
              className="max-w-[170px] truncate"
            >
              {v.next.label}
            </Button>
          )}
        </div>
      </div>
      {v.current?.state === "blocked" && <p className="-mt-1 truncate px-4 pb-2.5 text-[11.5px] text-warn">{v.current.detail}</p>}
    </li>
  );
}
