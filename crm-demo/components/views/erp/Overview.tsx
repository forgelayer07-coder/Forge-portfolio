"use client";
/** Operations overview: the plant at a glance, the acting role's work for today, and every order in flight. */
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CircleCheckBig, Cuboid, ListChecks } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { erpOf } from "@/domain/erp/config";
import { opsKpis, opsTasksFor, orderViews, siteSummary, stationViews, type OrderView, type StepKey } from "@/domain/erp/selectors";
import { fmtDateLong } from "@/domain/dates";
import { inr } from "@/domain/money";
import { ROLE_LABEL } from "@/domain/policy";
import { cn } from "@/lib/cn";
import { stagger } from "@/lib/motion";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { DOT, DocChip, KpiStrip, TaskRow, ZONE_HREF, ZONE_ICON, type Kpi } from "../../ops/bits";
import { Button } from "../../ui/Button";
import { Card, CardHead, PageHeader } from "../../ui/Card";
import { OpsGate } from "./common";

export function OpsKpis() {
  const data = useData();
  const now = useNow();
  const k = useMemo(() => opsKpis(data, now), [data, now]);
  const items: Kpi[] = [
    { key: "flight", label: "Orders in flight", value: k.inFlight, rule: "Open sales orders not yet delivered and paid.", href: "/orders/" },
    { key: "late", label: "Late", value: k.late, tone: k.late ? "warn" : "neutral", rule: "Open orders past their promised date with goods still to dispatch.", href: "/orders/?f=late" },
    { key: "short", label: "Shortages", value: k.shortages, tone: k.shortages ? "warn" : "neutral", rule: "Items whose open demand (orders and planned jobs) isn't covered by stock on hand.", href: "/inventory/?f=short" },
    { key: "stock", label: "Stock value", value: k.stockValue, kind: "inr", rule: "On hand in stores, finished goods and QC hold, at standard cost. On hand is the sum of the stock ledger.", href: "/inventory/" },
    { key: "collect", label: "To collect", value: k.toCollect, kind: "inr", rule: "Invoiced and not yet received, across all customers.", href: "/billing/" },
    { key: "overdue", label: "Overdue", value: k.overdue, kind: "inr", tone: k.overdue ? "danger" : "neutral", sub: `${k.overdueCount} invoice${k.overdueCount === 1 ? "" : "s"}`, rule: "Outstanding on invoices past their due date.", href: "/billing/?f=overdue" },
  ];
  return <KpiStrip items={items} />;
}

const FLOW: { key: StepKey | "collect"; label: string }[] = [
  { key: "material", label: "Material" },
  { key: "production", label: "Production" },
  { key: "quality", label: "Quality" },
  { key: "dispatched", label: "To dispatch" },
  { key: "transit", label: "On the road" },
  { key: "collect", label: "To collect" },
];

export function OpsOverview({ embedded }: { embedded?: boolean }) {
  return (
    <OpsGate>
      <OverviewBody embedded={embedded} />
    </OpsGate>
  );
}

function OverviewBody({ embedded }: { embedded?: boolean }) {
  const data = useData();
  const actor = useActor();
  const bp = useBlueprint();
  const now = useNow();
  const cfg = erpOf(data.workspace.industry)!;
  const tasks = useMemo(() => opsTasksFor(data, actor, now), [data, actor, now]);
  const orders = useMemo(() => orderViews(data, now).filter((v) => v.so.status === "open" && v.current), [data, now]);
  const zones = useMemo(() => siteSummary(data, now), [data, now]);
  const stations = useMemo(() => stationViews(data, now), [data, now]);
  const flow = FLOW.filter((f) => cfg.make || (f.key !== "production" && f.key !== "quality"));
  const bucket = (v: OrderView): StepKey | "collect" => (v.current!.key === "paid" || v.current!.key === "delivered" ? "collect" : v.current!.key);

  return (
    <div>
      {!embedded && (
        <PageHeader
          eyebrow={fmtDateLong(now)}
          title="Operations"
          sub={`${bp.company.short}: every order from confirmation to cash, on one record`}
          actions={
            <Button variant="secondary" onClick={() => useUi.getState().setView("ops")}>
              <Cuboid /> Operations View
            </Button>
          }
        />
      )}
      <OpsKpis />

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <motion.div {...stagger(2)}>
            <Card>
              <CardHead
                icon={<ListChecks />}
                title={`${actor.first}'s work in operations`}
                sub={tasks.length ? `${tasks.length} waiting · ${ROLE_LABEL[actor.role]}` : `${ROLE_LABEL[actor.role]} · nothing waiting`}
                action={
                  <Link href="/today/" className="text-[12.5px] font-medium text-muted hover:text-ink">
                    Today <ArrowRight className="inline size-3.5" />
                  </Link>
                }
              />
              {tasks.length === 0 ? (
                <div className="flex items-center gap-3 px-5 pb-5 text-[13px] text-muted">
                  <CircleCheckBig className="size-4 text-accent" />
                  Nothing in operations for this role right now. Switch role under Acting as to see the store keeper, purchase, shop floor, QC or accounts.
                </div>
              ) : (
                <ul className="px-3 pb-3">
                  <AnimatePresence initial={false}>
                    {tasks.slice(0, 8).map((t) => (
                      <TaskRow key={t.id} t={t} />
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </Card>
          </motion.div>

          <motion.div {...stagger(3)}>
            <Card>
              <CardHead title="Orders in flight" sub={`${orders.length} open, by where they are now`} action={<Link href="/orders/" className="text-[12.5px] font-medium text-muted hover:text-ink">All orders <ArrowRight className="inline size-3.5" /></Link>} />
              <div className={cn("grid gap-2 px-4 pb-4", flow.length === 6 ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-6" : "grid-cols-2 sm:grid-cols-4")}>
                {flow.map((f) => {
                  const xs = orders.filter((v) => bucket(v) === f.key);
                  const blocked = xs.filter((v) => v.current!.state === "blocked").length;
                  return (
                    <div key={f.key} className="min-w-0 rounded-xl border border-line bg-surface-2 p-3">
                      <p className="truncate text-[11.5px] font-medium text-muted">{f.label}</p>
                      <p className="mt-1 flex items-baseline gap-2">
                        <span className="display num text-[22px] leading-none font-semibold text-ink">{xs.length}</span>
                        {blocked > 0 && <span className="rounded-full bg-warn-soft px-1.5 text-[10.5px] font-semibold whitespace-nowrap text-warn">{blocked} stuck</span>}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {xs.slice(0, 3).map((v) => (
                          <DocChip key={v.so.id} number={v.so.number} className={cn(v.current!.state === "blocked" && "bg-warn-soft text-warn")} />
                        ))}
                        {xs.length > 3 && <span className="text-[11px] text-muted">+{xs.length - 3}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </motion.div>
        </div>

        <div className="space-y-5">
          <motion.div {...stagger(3)}>
            <Card>
              <CardHead icon={<Cuboid />} title="The site" sub="Each area, live" />
              <ul className="px-3 pb-3">
                {zones.map((z) => {
                  const Icon = ZONE_ICON[z.zone];
                  return (
                    <li key={z.zone}>
                      <Link href={ZONE_HREF[z.zone]} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2">
                        <span className="grid size-8 place-items-center rounded-xl bg-surface-3 text-ink-2 [&_svg]:size-4">
                          <Icon />
                        </span>
                        <span className="min-w-0 flex-1 text-[13px] font-medium text-ink">{z.title}</span>
                        <span className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
                          <span className={cn("size-2 rounded-full", DOT[z.tone])} aria-hidden />
                          {z.value}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </motion.div>
          {stations.length > 0 && (
            <motion.div {...stagger(4)}>
              <Card>
                <CardHead title="Shop floor" sub="Stack lights follow the work orders" action={<Link href="/production/" className="text-[12.5px] font-medium text-muted hover:text-ink">Board <ArrowRight className="inline size-3.5" /></Link>} />
                <ul className="grid grid-cols-2 gap-2 px-4 pb-4">
                  {stations.map((s) => (
                    <li key={s.name} className="rounded-xl border border-line p-2.5">
                      <p className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
                        <StackLight state={s.state} />
                        <span className="truncate">{s.name}</span>
                      </p>
                      <p className="mt-1 truncate text-[11.5px] text-muted">{s.note ?? "Idle"}</p>
                    </li>
                  ))}
                </ul>
              </Card>
            </motion.div>
          )}
          <p className="px-1 text-[12px] text-muted">
            {inr(opsKpis(data, now).stockValue, "compact")} of stock · {data.erp!.suppliers.length} suppliers · fictional data
          </p>
        </div>
      </div>
    </div>
  );
}

/** Industrial stack light: green running, amber attention, off when idle. Always paired with text. */
export function StackLight({ state, className }: { state: "idle" | "running" | "attention"; className?: string }) {
  return (
    <span className={cn("relative inline-grid size-2.5 shrink-0 place-items-center", className)} aria-label={state === "running" ? "Running" : state === "attention" ? "Needs attention" : "Idle"} role="img">
      <span className={cn("size-2.5 rounded-full", state === "running" ? "bg-[var(--viz-1)]" : state === "attention" ? "bg-warn" : "bg-line-2")} />
      {state !== "idle" && (
        <motion.span
          aria-hidden
          className={cn("absolute inset-0 rounded-full", state === "running" ? "bg-[var(--viz-1)]" : "bg-warn")}
          animate={{ opacity: [0.5, 0, 0.5], scale: [1, 2.2, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
      )}
    </span>
  );
}
