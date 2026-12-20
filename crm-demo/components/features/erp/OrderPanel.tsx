"use client";
import { Ban, Ellipsis, IndianRupee, PackageCheck, ShoppingBag } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { fmtDate, relDay } from "@/domain/dates";
import { inr, num } from "@/domain/money";
import { orderProgress } from "@/domain/erp/commands";
import { dispatchQueues, orderView, PO_STATUS, WO_STATE, woCard, type OrderView } from "@/domain/erp/selectors";
import { dispatchedQty, packedQty } from "@/domain/erp/stock";
import { cn } from "@/lib/cn";
import { useIntent, useNav } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { DocChip, OrderTracker, StatusBadge } from "../../ops/bits";
import { OrgMark } from "../../ui/Avatar";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "../../ui/Menu";
import { Section } from "../bits";
import { Facts, MiniTable, NextCallout, NotFound, PanelShell, Timeline } from "./panelBits";

export function OrderPanel({ id }: { id: string }) {
  const data = useData();
  const now = useNow();
  const v = useMemo(() => {
    const so = data.erp?.salesOrders.find((s) => s.id === id);
    return so ? orderView(data, so, now) : null;
  }, [data, id, now]);
  if (!v) return <NotFound what="Sales order" />;
  return <OrderBody v={v} />;
}

function OrderBody({ v }: { v: OrderView }) {
  const data = useData();
  const now = useNow();
  const run = useIntent();
  const { openAccount, openDeal } = useNav();
  const erp = data.erp!;
  const so = v.so;
  const deal = so.dealId ? data.deals.find((d) => d.id === so.dealId) : undefined;
  const owner = data.users.find((u) => u.id === so.ownerId);
  const packable = dispatchQueues(data, now).toPack.find((r) => r.so.id === so.id);
  const progress = orderProgress(erp, so.id);
  const ids = [so.id, ...v.workOrders.map((w) => w.id), ...erp.inspections.filter((i) => v.workOrders.some((w) => w.id === i.woId)).map((i) => i.id), ...v.shipments.map((s) => s.id), ...v.invoices.map((i) => i.id), ...erp.receipts.filter((r) => r.soId === so.id).map((r) => r.id)];

  return (
    <PanelShell
      icon={<ShoppingBag />}
      eyebrow={
        <span className="flex items-center gap-2">
          Sales order <span className="font-mono text-ink-2">{so.number}</span>
        </span>
      }
      title={
        <button onClick={() => v.account && openAccount(v.account.id)} className="flex items-center gap-2.5 text-left hover:underline">
          <OrgMark name={v.account?.name ?? "?"} size="sm" />
          {v.account?.name}
        </button>
      }
      sub={`${v.account?.city}, ${v.account?.state} · ${so.source}${owner ? ` · ${owner.first}` : ""}`}
      badges={
        <>
          <StatusBadge s={v.status} />
          {v.late && <Badge tone="warn">{v.lateDays} days late</Badge>}
          {v.hold && <Badge tone="danger">Credit hold</Badge>}
          <Badge tone="neutral">{v.makes ? "Made to order" : "From stock"}</Badge>
        </>
      }
      actions={
        <Menu>
          <MenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More actions">
              <Ellipsis />
            </Button>
          </MenuTrigger>
          <MenuContent>
            {deal && <MenuItem onSelect={() => openDeal(deal.id)}>Open the won {data.workspace.industry === "manufacturing" ? "opportunity" : "deal"}</MenuItem>}
            <MenuItem icon={<IndianRupee />} onSelect={() => useUi.getState().open({ type: "payment", invoiceId: null, soId: so.id })}>
              Record an advance…
            </MenuItem>
            <MenuItem danger icon={<Ban />} disabled={!!progress || so.status !== "open"} onSelect={() => useUi.getState().open({ type: "cancel-so", soId: so.id })}>
              Cancel order…
            </MenuItem>
          </MenuContent>
        </Menu>
      }
    >
      <Facts
        className="mt-4"
        items={[
          ["Order value", inr(v.total.grand)],
          ["Promised", <span key="p" className={cn(v.late && "text-warn")}>{fmtDate(so.promisedAt)}</span>],
          ["Customer PO", <span key="c" className="font-mono text-[12px]">{so.customerPo}</span>],
          ["Invoiced", inr(v.billed, "compact")],
          ["Received", inr(v.paid + v.advance, "compact")],
          ["Outstanding", <span key="o" className={cn(v.outstanding > 0 && "text-ink")}>{inr(v.outstanding, "compact")}</span>],
        ]}
      />
      {so.status === "cancelled" ? (
        <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-muted">Cancelled: {so.cancelledReason}</p>
      ) : (
        <NextCallout next={v.next} />
      )}
      {v.hold && (
        <div className="mt-3 rounded-2xl border border-danger/30 bg-danger-soft/60 px-4 py-3 text-[12.5px]">
          <p className="font-semibold text-danger">Credit hold</p>
          <p className="mt-0.5 text-ink-2">
            {inr(v.hold.amount, "compact")} overdue from {v.hold.invoices.map((i) => i.number).join(", ")} (oldest {v.hold.days} days). Goods wait until it&apos;s collected, or accounts releases the hold with a reason.
          </p>
          <div className="mt-2 flex gap-2">
            <Button size="xs" variant="secondary" onClick={() => run({ type: "record-payment", invoiceId: v.hold!.invoices[0].id })}>
              Record payment
            </Button>
            <Button size="xs" variant="ghost" onClick={() => run({ type: "release-hold", soId: so.id })}>
              Release hold…
            </Button>
          </div>
        </div>
      )}

      {so.status === "open" && (
        <Section title="Progress">
          <OrderTracker steps={v.steps} variant="vertical" />
        </Section>
      )}

      <Section
        title={`Lines (${so.lines.length})`}
        action={
          packable && (
            <Button size="xs" variant="secondary" onClick={() => run({ type: "pack", soId: so.id })}>
              <PackageCheck /> Pack {packable.complete ? "order" : "what's ready"}
            </Button>
          )
        }
      >
        <MiniTable
          head={["Item", "Qty", "Ready", "Shipped", "Amount"]}
          rows={so.lines.map((l) => {
            const item = erp.items.find((i) => i.id === l.itemId);
            const service = item?.kind === "service";
            const shipped = service ? 0 : dispatchedQty(erp, l.id);
            const packed = service ? 0 : packedQty(erp, l.id);
            return [
              <span key="n" className="block min-w-[180px]">
                <span className="block font-medium text-ink">{l.name}</span>
                <span className="text-[11.5px] text-muted">
                  {item?.code} · {service ? "service" : item?.kind === "make" ? "made here" : "from stock"}
                </span>
              </span>,
              num(l.qty),
              service ? "—" : packed ? `${num(packed)} packed` : "",
              service ? "—" : num(shipped),
              inr(Math.round(l.qty * l.price * (1 - l.discountPct / 100)), "compact"),
            ];
          })}
        />
      </Section>

      <Section title="Documents">
        <ul className="space-y-1.5">
          {v.workOrders.map((w) => {
            const c = woCard(data, w, now);
            return (
              <DocLine key={w.id} number={w.number} label={`${w.qty} × ${c.item.name}`} right={<StatusBadge s={WO_STATE[c.state]} />} />
            );
          })}
          {v.shipments.map((s) => (
            <DocLine key={s.id} number={s.number} label={s.status === "packed" ? `Packed ${relDay(s.packedAt, now).toLowerCase()}` : `${s.mode === "service" ? "Services billed" : `Dispatched ${fmtDate(s.dispatchedAt!)}`}${s.vehicle ? ` · ${s.vehicle}` : ""}`} right={<Badge tone={s.status === "delivered" ? "ok" : s.status === "dispatched" ? "info" : "accent"}>{s.status}</Badge>} />
          ))}
          {v.invoices.map((i) => (
            <DocLine key={i.id} number={i.number} label={`Issued ${fmtDate(i.issuedAt)} · due ${fmtDate(i.dueAt)}`} right={<Badge tone={i.exportedAt ? "neutral" : "violet"}>{i.exportedAt ? "In Tally" : "Not exported"}</Badge>} />
          ))}
          {erp.receipts.filter((r) => r.soId === so.id).map((r) => (
            <DocLine key={r.id} number={r.number} label={`${inr(r.amount, "compact")} by ${r.mode} · ${fmtDate(r.receivedAt)}`} right={<Badge tone="ok">received</Badge>} />
          ))}
          {erp.purchaseOrders
            .filter((p) => (p.status === "open" || p.status === "awaiting") && p.reason.includes(so.number))
            .map((p) => (
              <DocLine key={p.id} number={p.number} label={p.reason} right={<StatusBadge s={PO_STATUS[p.status]} />} />
            ))}
          {!v.workOrders.length && !v.shipments.length && !v.invoices.length && <li className="text-[13px] text-muted">No documents yet.</li>}
        </ul>
      </Section>

      <Timeline ids={ids} />
    </PanelShell>
  );
}

function DocLine({ number, label, right }: { number: string; label: string; right?: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2">
      <DocChip number={number} />
      <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-2">{label}</span>
      {right}
    </li>
  );
}
