"use client";
import { Ban, Boxes, Check, PackageOpen, ShoppingCart, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import { cancelPurchaseOrder, decidePurchaseOrder } from "@/domain/erp/commands";
import { erpOf } from "@/domain/erp/config";
import { itemLedger, poView, STOCK_STATUS, stockRowOf } from "@/domain/erp/selectors";
import { fmtDate, fmtTime, relDay } from "@/domain/dates";
import { inr, num } from "@/domain/money";
import { canOps } from "@/domain/erp/policy";
import { cn } from "@/lib/cn";
import { useAct, useIntent } from "@/lib/hooks";
import { useActor, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { DocChip, StatusBadge, StockBar } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Input, Textarea } from "../../ui/Field";
import { Section } from "../bits";
import { Facts, MiniTable, NotFound, PanelShell, Timeline } from "./panelBits";

// ---------------------------------------------------------------- purchase order

export function PurchasePanel({ id }: { id: string }) {
  const data = useData();
  const now = useNow();
  const actor = useActor();
  const act = useAct();
  const run = useIntent();
  const [comment, setComment] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const v = useMemo(() => {
    const po = data.erp?.purchaseOrders.find((p) => p.id === id);
    return po ? poView(data, po, now) : null;
  }, [data, id, now]);
  if (!v) return <NotFound what="Purchase order" />;
  const { po, supplier } = v;
  const cfg = erpOf(data.workspace.industry)!;
  const by = data.users.find((u) => u.id === po.createdBy);
  const interState = supplier.state.toLowerCase() !== data.workspace.state.toLowerCase();

  return (
    <PanelShell
      icon={<PackageOpen />}
      eyebrow={
        <span className="flex items-center gap-2">
          Purchase order <span className="font-mono text-ink-2">{po.number}</span>
        </span>
      }
      title={supplier.name}
      sub={`${supplier.city}, ${supplier.state} · GSTIN ${supplier.gstin} · ${supplier.contact}`}
      badges={
        <>
          <StatusBadge s={v.status} />
          {po.reason && <Badge tone="neutral">{po.reason}</Badge>}
        </>
      }
    >
      <Facts
        className="mt-4"
        items={[
          ["Value before GST", inr(v.value)],
          ["Expected", po.status === "open" ? `${fmtDate(po.expectedAt)} (${relDay(po.expectedAt, now).toLowerCase()})` : fmtDate(po.expectedAt)],
          ["Raised by", `${by?.first ?? "—"}, ${fmtDate(po.createdAt)}`],
          ["Received", `${num(v.received)} of ${num(v.ordered)}`],
          ["Tax", interState ? "IGST (inter-state)" : "CGST + SGST"],
          ["Lead time", `${supplier.leadDays} days`],
        ]}
      />

      {po.status === "awaiting" && po.approval && (
        <div className="mt-4 rounded-2xl border border-warn/35 bg-warn-soft/60 p-4">
          <p className="text-[13px] font-semibold text-warn">Waiting for the director</p>
          <p className="mt-0.5 text-[12.5px] text-ink-2">
            {inr(v.value, "compact")} is above the purchase officer&apos;s {inr(cfg.purchaseLimit * 100, "compact")} limit. Requested by {data.users.find((u) => u.id === po.approval!.requestedBy)?.first} {relDay(po.approval.requestedAt, now).toLowerCase()}.
          </p>
          {canOps(actor, "approvePo") ? (
            <>
              <Textarea className="mt-3 min-h-[56px]" placeholder="Comment (required to decline)" value={comment} onChange={(e) => setComment(e.target.value)} />
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="primary" onClick={() => act(decidePurchaseOrder, { poId: po.id, decision: "approved", comment })}>
                  <Check /> Approve
                </Button>
                <Button size="sm" variant="secondary" onClick={() => act(decidePurchaseOrder, { poId: po.id, decision: "rejected", comment })}>
                  <X /> Decline
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-2 text-[12px] text-muted">Only the director approves purchase orders above the limit. Switch to Priya (Director) under Acting as to decide.</p>
          )}
        </div>
      )}
      {po.status === "rejected" && po.approval?.comment && <p className="mt-4 rounded-xl bg-danger-soft/60 px-4 py-3 text-[13px] text-ink-2">Declined: “{po.approval.comment}”</p>}

      {(po.status === "open" || po.status === "awaiting") && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {po.status === "open" && (
            <Button variant="primary" onClick={() => run({ type: "receive", poId: po.id })}>
              <PackageOpen /> Receive goods
            </Button>
          )}
          {cancelling ? (
            <span className="flex flex-1 items-center gap-2">
              <Input autoFocus placeholder="Why cancel?" className="h-9" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason for cancelling" />
              <Button
                variant="danger"
                onClick={() => {
                  if (act(cancelPurchaseOrder, { poId: po.id, reason }).ok) setCancelling(false);
                }}
              >
                Cancel PO
              </Button>
            </span>
          ) : (
            v.received === 0 && (
              <Button variant="ghost" onClick={() => setCancelling(true)}>
                <Ban /> Cancel…
              </Button>
            )
          )}
        </div>
      )}

      <Section title="Lines">
        <MiniTable
          head={["Item", "Ordered", "Received", "Rate", "Value"]}
          rows={v.lines.map((l) => [
            <span key="n" className="block min-w-[160px]">
              <span className="block font-medium text-ink">{l.item.name}</span>
              <span className="text-[11.5px] text-muted">{l.item.code}</span>
            </span>,
            `${num(l.line.qty)} ${l.item.unit}`,
            <span key="r" className={cn(l.received >= l.line.qty ? "text-accent" : l.received > 0 ? "text-info" : "text-muted")}>{num(l.received)}</span>,
            inr(l.line.rate),
            inr(l.line.qty * l.line.rate, "compact"),
          ])}
        />
        <dl className="mt-3 ml-auto w-full max-w-[260px] space-y-1 text-[12.5px]">
          <div className="flex justify-between"><dt className="text-muted">Taxable</dt><dd className="num">{inr(v.totals.taxable)}</dd></div>
          {v.totals.igst > 0 ? (
            <div className="flex justify-between"><dt className="text-muted">IGST</dt><dd className="num">{inr(v.totals.igst)}</dd></div>
          ) : (
            <>
              <div className="flex justify-between"><dt className="text-muted">CGST</dt><dd className="num">{inr(v.totals.cgst)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">SGST</dt><dd className="num">{inr(v.totals.sgst)}</dd></div>
            </>
          )}
          <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Total</dt><dd className="num">{inr(v.totals.grand)}</dd></div>
        </dl>
      </Section>

      {v.grns.length > 0 && (
        <Section title="Goods received">
          <ul className="space-y-1.5">
            {v.grns.map((g) => (
              <li key={g.id} className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2 text-[12.5px]">
                <span className="num font-mono text-[11.5px] text-ink-2">{g.number}</span>
                <span className="min-w-0 flex-1 truncate text-ink-2">
                  {fmtDate(g.receivedAt)}, {fmtTime(g.receivedAt)} · {g.lines.map((l) => `${num(l.qty)} ${data.erp!.items.find((i) => i.id === l.itemId)?.code}`).join(", ")}
                </span>
                <span className="text-muted">{g.supplierDoc}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Timeline ids={[po.id, ...v.grns.map((g) => g.id)]} />
    </PanelShell>
  );
}

// ---------------------------------------------------------------- item

const KIND_LABEL = { make: "Made here", buy: "Bought for resale", material: "Raw material", service: "Service" } as const;
const MOVE_LABEL = { opening: "Opening stock", receipt: "Received", issue: "Issued to job", output: "Off the line", transfer: "Transfer", rework: "Back to rework", dispatch: "Dispatched", adjust: "Adjustment" } as const;

export function ItemPanel({ code }: { code: string }) {
  const data = useData();
  const run = useIntent();
  const erp = data.erp;
  const item = erp?.items.find((i) => i.code.toLowerCase() === code.toLowerCase());
  const row = useMemo(() => (erp && item ? stockRowOf(erp, item.id) : undefined), [erp, item]);
  const ledger = useMemo(() => (erp && item ? itemLedger(erp, item.id) : []), [erp, item]);
  if (!erp || !item || !row) return <NotFound what="Item" />;
  const sup = erp.suppliers.find((s) => s.id === item.supplierId);
  const bom = erp.boms.find((b) => b.itemId === item.id);
  const usedIn = erp.boms.filter((b) => b.components.some((c) => c.itemId === item.id)).map((b) => erp.items.find((i) => i.id === b.itemId)!);
  const pending = erp.adjustments.filter((a) => a.itemId === item.id && a.status === "pending");

  return (
    <PanelShell
      icon={<Boxes />}
      eyebrow={
        <span className="flex items-center gap-2">
          {item.category} <span className="font-mono text-ink-2">{item.code}</span>
        </span>
      }
      title={item.name}
      sub={`${KIND_LABEL[item.kind]} · HSN ${item.hsn} · GST ${item.gst}% · standard cost ${inr(item.cost)} per ${item.unit.toLowerCase()}`}
      badges={
        <>
          <StatusBadge s={STOCK_STATUS[row.status]} />
          {row.shortFor.length > 0 && <Badge tone="warn">Short for {row.shortFor.slice(0, 3).join(", ")}</Badge>}
          {pending.length > 0 && <Badge tone="violet">Count difference waiting for approval</Badge>}
        </>
      }
    >
      <div className="mt-4 rounded-2xl border border-line p-4">
        <div className="flex items-baseline justify-between">
          <p className="text-[12px] text-muted">{item.kind === "make" ? "Finished goods" : "Main stores"}</p>
          <p className="display num text-[22px] font-semibold text-ink">
            {num(row.available)} <span className="text-[13px] font-medium text-muted">{item.unit}</span>
          </p>
        </div>
        <StockBar className="mt-2" free={row.free} reserved={row.reserved} qcHold={row.qcHold} unit={item.unit} />
      </div>
      <Facts
        className="mt-3"
        items={[
          ["Needed by open orders and jobs", num(row.demand)],
          ["On order from suppliers", num(row.onOrder)],
          [item.kind === "make" ? "In production" : "Reorder level", item.kind === "make" ? num(row.inProduction) : `${num(item.reorderLevel)} (buy ${num(item.reorderQty)})`],
          ["Stock value", inr(row.value, "compact")],
          ["Rejected / scrap", num(row.rejected)],
          [sup ? "Supplier" : "Source", sup ? `${sup.name.split(" ")[0]} · ${sup.leadDays} days` : item.kind === "make" ? "Our shop floor" : "—"],
        ]}
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {item.supplierId && (
          <Button variant="secondary" onClick={() => run({ type: "buy", itemIds: [item.id] })}>
            <ShoppingCart /> Buy
          </Button>
        )}
        <Button variant="ghost" onClick={() => useUi.getState().open({ type: "adjust", itemId: item.id })}>
          <SlidersHorizontal /> Correct stock…
        </Button>
      </div>

      {bom && (
        <Section title="Bill of materials (per unit)">
          <MiniTable
            head={["Material", "Qty"]}
            rows={bom.components.map((c) => {
              const m = erp.items.find((i) => i.id === c.itemId)!;
              return [<span key="n" className="font-medium text-ink">{m.name}</span>, `${num(c.qty)} ${m.unit}`];
            })}
          />
          <p className="mt-2 text-[12px] text-muted">Route: {bom.routing.join(" → ")}</p>
        </Section>
      )}
      {usedIn.length > 0 && <p className="mt-4 text-[12.5px] text-muted">Used in: {usedIn.map((i) => i.name).join(", ")}</p>}

      <Section title={`Stock ledger (${ledger.length})`}>
        <p className="mb-2 text-[12px] text-muted">On hand is never typed in: it is the sum of these movements.</p>
        <MiniTable
          head={["When", "Movement", "Godown", "Qty", "Balance"]}
          rows={ledger.slice(0, 60).map(({ mv, balance }) => [
            <span key="w" className="whitespace-nowrap text-muted">{fmtDate(mv.at)}</span>,
            <span key="m" className="flex min-w-[150px] items-center gap-1.5">
              {MOVE_LABEL[mv.kind]}
              {/^(SO|WO|PO|GRN|QC|SH|ADJ)-/.test(mv.ref) ? <DocChip number={mv.ref} quiet /> : <span className="text-muted">{mv.ref === "Opening stock" ? "" : mv.ref}</span>}
            </span>,
            mv.godown,
            <span key="q" className={mv.qty < 0 ? "text-danger" : "text-accent"}>{mv.qty > 0 ? `+${num(mv.qty)}` : num(mv.qty)}</span>,
            num(balance),
          ])}
        />
      </Section>
      <Timeline ids={erp.adjustments.filter((a) => a.itemId === item.id).map((a) => a.id)} title="Adjustments" />
    </PanelShell>
  );
}
