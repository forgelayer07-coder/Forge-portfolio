"use client";
/** Operations dialogs. Forms keep their own state; every rule is checked by the domain command they submit. */
import { Ban, Check, Download, FileCode, IndianRupee, MapPin, PackageOpen, ShoppingCart, SlidersHorizontal, Truck, Unlock, X } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { invoiceStatus, invoiceTotals } from "@/domain/erp/billing";
import {
  cancelOrder, confirmDelivery, createPurchaseOrder, decideAdjustment, dispatchShipment, exportToTally, receiveGoods, recordPayment, releaseHold,
  requestAdjustment,
} from "@/domain/erp/commands";
import { erpOf } from "@/domain/erp/config";
import { EWAY_LIMIT, tallyXml } from "@/domain/erp/docs";
import { orderView, shipmentView, suggestionGroups } from "@/domain/erp/selectors";
import { onHand, receivedQty } from "@/domain/erp/stock";
import type { PayMode } from "@/domain/erp/types";
import { fmtDate } from "@/domain/dates";
import { inr, num, rupees } from "@/domain/money";
import type { Id } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct } from "@/lib/hooks";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { Simulated } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Field, Input, Select, Textarea } from "../../ui/Field";
import { Modal } from "../../ui/Overlay";
import { close, Footer, useDialog } from "../dialogs";

// ---------------------------------------------------------------- buy (raise a purchase order)

export function BuyDialog() {
  const d = useDialog("buy");
  return (
    <Modal open={!!d} onClose={close} title="Raise a purchase order" sub="Quantities come from the reorder levels and what open jobs and orders need." icon={<ShoppingCart />} size="lg" footer={<Footer form="f-buy" label="Raise PO" />}>
      {d && <BuyForm key={d.itemIds.join()} itemIds={d.itemIds} />}
    </Modal>
  );
}

function BuyForm({ itemIds }: { itemIds: Id[] }) {
  const data = useData();
  const actor = useActor();
  const act = useAct();
  const erp = data.erp!;
  const cfg = erpOf(data.workspace.industry)!;
  const groups = useMemo(() => suggestionGroups(data), [data]);
  const asked = erp.items.filter((i) => itemIds.includes(i.id));
  const supplierIds = [...new Set([...asked.map((i) => i.supplierId).filter(Boolean) as Id[], ...groups.map((g) => g.supplier.id)])];
  const [supplierId, setSupplierId] = useState<Id>(asked[0]?.supplierId ?? groups[0]?.supplier.id ?? erp.suppliers[0].id);
  const group = groups.find((g) => g.supplier.id === supplierId);
  const catalogue = erp.items.filter((i) => i.supplierId === supplierId);
  const initial = (sid: Id) =>
    Object.fromEntries(
      erp.items
        .filter((i) => i.supplierId === sid)
        .map((i) => {
          const sug = groups.find((g) => g.supplier.id === sid)?.lines.find((l) => l.itemId === i.id);
          const want = itemIds.includes(i.id) || !!sug;
          return [i.id, want ? String(sug?.qty ?? Math.max(1, i.reorderQty)) : ""];
        }),
    );
  const [qty, setQty] = useState<Record<Id, string>>(() => initial(supplierId));
  const [reason, setReason] = useState(group?.lines[0]?.reason ?? "Replenish stock");
  const lines = catalogue.map((i) => ({ item: i, qty: Number(qty[i.id] || 0) })).filter((l) => l.qty > 0);
  const value = lines.reduce((s, l) => s + l.qty * l.item.cost, 0);
  const over = actor.role !== "owner" && value > cfg.purchaseLimit * 100;
  const sup = erp.suppliers.find((s) => s.id === supplierId)!;

  const pick = (sid: Id) => {
    setSupplierId(sid);
    setQty(initial(sid));
    setReason(groups.find((g) => g.supplier.id === sid)?.lines[0]?.reason ?? "Replenish stock");
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(createPurchaseOrder, { supplierId, lines: lines.map((l) => ({ itemId: l.item.id, qty: l.qty })), reason });
    if (o.ok) close();
  };
  return (
    <form id="f-buy" onSubmit={submit} className="space-y-4">
      <Field label="Supplier" htmlFor="buy-sup" hint={`${sup.city}, ${sup.state} · usually delivers in ${sup.leadDays} days · ${sup.supplies}`}>
        <Select id="buy-sup" value={supplierId} onChange={(e) => pick(e.target.value)}>
          {erp.suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {supplierIds.includes(s.id) && groups.some((g) => g.supplier.id === s.id && g.urgent) ? " · needed now" : ""}
            </option>
          ))}
        </Select>
      </Field>
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full text-[12.5px]">
          <thead className="bg-surface-2 text-[11.5px] text-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Item</th>
              <th className="px-3 py-2 text-right font-medium">Free</th>
              <th className="px-3 py-2 text-right font-medium">Rate</th>
              <th className="w-[110px] px-3 py-2 text-right font-medium">Order qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {catalogue.map((i) => {
              const sug = group?.lines.find((l) => l.itemId === i.id);
              return (
                <tr key={i.id} className={cn(sug?.short && "bg-warn-soft/40")}>
                  <td className="px-3 py-2">
                    <span className="block font-medium text-ink">{i.name}</span>
                    <span className="text-[11.5px] text-muted">{sug ? sug.reason : `${i.code} · reorder at ${num(i.reorderLevel)}`}</span>
                  </td>
                  <td className="num px-3 py-2 text-right">{num(onHand(erp, i.id, "MS"))}</td>
                  <td className="num px-3 py-2 text-right">{inr(i.cost)}</td>
                  <td className="px-3 py-2 text-right">
                    <Input type="number" min={0} inputMode="numeric" className="h-8 text-right" value={qty[i.id] ?? ""} onChange={(e) => setQty((q) => ({ ...q, [i.id]: e.target.value }))} aria-label={`Quantity of ${i.name}`} placeholder="0" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-4 py-3">
        <span className="text-[13px] text-muted">
          Value before GST <span className="num ml-1 font-semibold text-ink">{inr(value)}</span>
        </span>
        {over ? <Badge tone="warn">Above your {inr(cfg.purchaseLimit * 100, "compact")} limit: the director approves it</Badge> : <Badge tone="ok">{actor.role === "owner" ? "Approved by you as director" : "Within your limit"}</Badge>}
      </div>
      <Field label="Reason" htmlFor="buy-reason">
        <Input id="buy-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </form>
  );
}

// ---------------------------------------------------------------- receive

export function ReceiveDialog() {
  const d = useDialog("receive");
  const data = useData();
  const po = d ? data.erp?.purchaseOrders.find((p) => p.id === d.poId) : undefined;
  const sup = po ? data.erp?.suppliers.find((s) => s.id === po.supplierId) : undefined;
  return (
    <Modal open={!!d} onClose={close} title={po ? `Receive ${po.number}` : "Receive goods"} sub={sup && `${sup.name} · expected ${fmtDate(po!.expectedAt)}`} icon={<PackageOpen />} size="lg" footer={<Footer form="f-receive" label="Post goods receipt" />}>
      {d && po && <ReceiveForm key={po.id} poId={po.id} />}
    </Modal>
  );
}

function ReceiveForm({ poId }: { poId: Id }) {
  const data = useData();
  const act = useAct();
  const erp = data.erp!;
  const po = erp.purchaseOrders.find((p) => p.id === poId)!;
  const [qty, setQty] = useState<Record<Id, string>>(() => Object.fromEntries(po.lines.map((l) => [l.id, String(l.qty - receivedQty(erp, l.id))])));
  const [doc, setDoc] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(receiveGoods, { poId, lines: po.lines.map((l) => ({ poLineId: l.id, qty: Number(qty[l.id] || 0) })), supplierDoc: doc });
    if (o.ok) close();
  };
  return (
    <form id="f-receive" onSubmit={submit} className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full text-[12.5px]">
          <thead className="bg-surface-2 text-[11.5px] text-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Item</th>
              <th className="px-3 py-2 text-right font-medium">Ordered</th>
              <th className="px-3 py-2 text-right font-medium">Pending</th>
              <th className="w-[120px] px-3 py-2 text-right font-medium">Arrived now</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {po.lines.map((l) => {
              const item = erp.items.find((i) => i.id === l.itemId)!;
              const pending = l.qty - receivedQty(erp, l.id);
              return (
                <tr key={l.id}>
                  <td className="px-3 py-2 font-medium text-ink">{item.name}</td>
                  <td className="num px-3 py-2 text-right">{num(l.qty)}</td>
                  <td className="num px-3 py-2 text-right">{num(pending)}</td>
                  <td className="px-3 py-2 text-right">
                    <Input type="number" min={0} inputMode="numeric" disabled={pending <= 0} className="h-8 text-right" value={qty[l.id]} onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value }))} aria-label={`Received quantity of ${item.name}`} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Field label="Supplier invoice or delivery challan number" htmlFor="rcv-doc" hint="So the receipt can be matched to their bill.">
        <Input id="rcv-doc" value={doc} onChange={(e) => setDoc(e.target.value)} placeholder="e.g. TSS/INV/4417" autoFocus />
      </Field>
    </form>
  );
}

// ---------------------------------------------------------------- dispatch

export function DispatchDialog() {
  const d = useDialog("dispatch");
  const data = useData();
  const sh = d ? data.erp?.shipments.find((s) => s.id === d.shipmentId) : undefined;
  return (
    <Modal open={!!d} onClose={close} title={sh ? `Dispatch ${sh.number}` : "Dispatch"} sub="The tax invoice is raised now, before the goods leave (GST rule). Invoices can't be undone." icon={<Truck />} footer={<Footer form="f-dispatch" label="Dispatch and invoice" />}>
      {d && sh && <DispatchForm key={sh.id} shipmentId={sh.id} />}
    </Modal>
  );
}

function DispatchForm({ shipmentId }: { shipmentId: Id }) {
  const data = useData();
  const now = useNow();
  const act = useAct();
  const cfg = erpOf(data.workspace.industry)!;
  const v = shipmentView(data, data.erp!.shipments.find((s) => s.id === shipmentId)!, now);
  const goods = v.sh.mode === "goods";
  const [vehicle, setVehicle] = useState(cfg.vehicles[0] ?? "");
  const [driver, setDriver] = useState(cfg.drivers[0] ?? "");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(dispatchShipment, { shipmentId, vehicle, driver });
    if (o.ok) close();
  };
  return (
    <form id="f-dispatch" onSubmit={submit} className="space-y-4">
      <div className="rounded-xl bg-surface-2 px-4 py-3 text-[13px]">
        <p className="font-medium text-ink">
          {v.account?.name}, {v.account?.city}
        </p>
        <p className="mt-0.5 text-muted">
          {inr(v.value)} incl. GST · {v.interState ? "inter-state: IGST" : "within the state: CGST + SGST"}
        </p>
        {goods && (
          <p className="mt-1.5 flex items-center gap-2 text-ink-2">
            {v.value - 0 > EWAY_LIMIT ? "An e-way bill is generated with the invoice" : "No e-way bill needed (under ₹50,000)"}
            {v.value > EWAY_LIMIT && <Simulated />}
          </p>
        )}
      </div>
      {v.hold && <p className="rounded-xl bg-danger-soft px-4 py-3 text-[12.5px] text-danger">This order is on credit hold. Dispatch will be refused until the hold is released.</p>}
      {goods && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Vehicle" htmlFor="dp-veh">
            <Input id="dp-veh" list="dp-vehicles" value={vehicle} onChange={(e) => setVehicle(e.target.value)} />
            <datalist id="dp-vehicles">
              {cfg.vehicles.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </Field>
          <Field label="Driver" htmlFor="dp-drv">
            <Input id="dp-drv" list="dp-drivers" value={driver} onChange={(e) => setDriver(e.target.value)} />
            <datalist id="dp-drivers">
              {cfg.drivers.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </Field>
        </div>
      )}
    </form>
  );
}

// ---------------------------------------------------------------- deliver

export function DeliverDialog() {
  const d = useDialog("deliver");
  const data = useData();
  const sh = d ? data.erp?.shipments.find((s) => s.id === d.shipmentId) : undefined;
  return (
    <Modal open={!!d} onClose={close} title={sh ? `Proof of delivery: ${sh.number}` : "Proof of delivery"} icon={<MapPin />} size="sm" footer={<Footer form="f-deliver" label="Confirm delivery" />}>
      {d && sh && <DeliverForm key={sh.id} shipmentId={sh.id} />}
    </Modal>
  );
}

function DeliverForm({ shipmentId }: { shipmentId: Id }) {
  const data = useData();
  const act = useAct();
  const sh = data.erp!.shipments.find((s) => s.id === shipmentId)!;
  const so = data.erp!.salesOrders.find((s) => s.id === sh.soId)!;
  const contact = data.contacts.find((c) => c.accountId === so.accountId && c.primary);
  const [who, setWho] = useState(contact?.name ?? "");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(confirmDelivery, { shipmentId, receivedBy: who });
    if (o.ok) close();
  };
  return (
    <form id="f-deliver" onSubmit={submit}>
      <Field label="Signed by" htmlFor="dl-who" hint="The name on the signed delivery challan.">
        <Input id="dl-who" value={who} onChange={(e) => setWho(e.target.value)} autoFocus />
      </Field>
    </form>
  );
}

// ---------------------------------------------------------------- payment

const MODES: PayMode[] = ["NEFT", "RTGS", "UPI", "Cheque"];

export function PaymentDialog() {
  const d = useDialog("payment");
  return (
    <Modal open={!!d} onClose={close} title={d?.invoiceId ? "Record a payment" : "Record an advance"} sub="Matched to the invoice, or held as an advance on the order and applied at dispatch." icon={<IndianRupee />} size="sm" footer={<Footer form="f-pay" label="Record payment" />}>
      {d && <PaymentForm key={`${d.invoiceId}${d.soId}`} invoiceId={d.invoiceId} soId={d.soId} />}
    </Modal>
  );
}

function PaymentForm({ invoiceId, soId }: { invoiceId: Id | null; soId?: Id }) {
  const data = useData();
  const now = useNow();
  const act = useAct();
  const erp = data.erp!;
  const inv = invoiceId ? erp.invoices.find((i) => i.id === invoiceId) : undefined;
  const so = erp.salesOrders.find((s) => s.id === (inv?.soId ?? soId));
  const due = inv ? invoiceStatus(erp, inv, data.workspace.state, now).outstanding : so ? orderView(data, so, now).advanceDue : 0;
  const [amount, setAmount] = useState(String(Math.round(due / 100)));
  const [mode, setMode] = useState<PayMode>(due > rupees(200000) ? "RTGS" : "NEFT");
  const [ref, setRef] = useState("");
  const account = data.accounts.find((a) => a.id === (inv?.accountId ?? so?.accountId));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!account) return;
    const o = act(recordPayment, { accountId: account.id, invoiceId: inv?.id ?? null, soId: so?.id ?? null, amount: rupees(Number(amount || 0)), mode, ref });
    if (o.ok) close();
  };
  return (
    <form id="f-pay" onSubmit={submit} className="space-y-4">
      <div className="rounded-xl bg-surface-2 px-4 py-3 text-[13px]">
        <p className="font-medium text-ink">{account?.name}</p>
        <p className="text-muted">
          {inv ? `${inv.number}: ${inr(due)} outstanding` : so ? `${so.number}: ${so.advancePct}% advance, ${inr(due)} still due` : ""}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount (₹)" htmlFor="pay-amt">
          <Input id="pay-amt" type="number" min={1} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Field label="Mode" htmlFor="pay-mode">
          <Select id="pay-mode" value={mode} onChange={(e) => setMode(e.target.value as PayMode)}>
            {MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={mode === "Cheque" ? "Cheque number" : "UTR / reference"} htmlFor="pay-ref" optional>
        <Input id="pay-ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder={mode === "Cheque" ? "Chq 448120" : "UTR 4418 2093 1177"} />
      </Field>
    </form>
  );
}

// ---------------------------------------------------------------- stock correction

export function AdjustDialog() {
  const d = useDialog("adjust");
  const data = useData();
  const item = d ? data.erp?.items.find((i) => i.id === d.itemId) : undefined;
  return (
    <Modal open={!!d} onClose={close} title="Correct stock" sub={item && `${item.name} (${item.code})`} icon={<SlidersHorizontal />} size="sm" footer={<Footer form="f-adj" label="Submit correction" />}>
      {d && item && <AdjustForm key={item.id} itemId={item.id} />}
    </Modal>
  );
}

function AdjustForm({ itemId }: { itemId: Id }) {
  const data = useData();
  const actor = useActor();
  const act = useAct();
  const erp = data.erp!;
  const item = erp.items.find((i) => i.id === itemId)!;
  const [godown, setGodown] = useState<"MS" | "FG">(item.kind === "make" ? "FG" : "MS");
  const [diff, setDiff] = useState("-1");
  const [reason, setReason] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(requestAdjustment, { itemId, godown, qty: Number(diff), reason });
    if (o.ok) close();
  };
  return (
    <form id="f-adj" onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Godown" htmlFor="adj-g" hint={`${num(onHand(erp, itemId, godown))} on hand`}>
          <Select id="adj-g" value={godown} onChange={(e) => setGodown(e.target.value as "MS" | "FG")}>
            <option value="MS">Main stores</option>
            <option value="FG">Finished goods</option>
          </Select>
        </Field>
        <Field label="Difference" htmlFor="adj-q" hint="−2 if two are missing">
          <Input id="adj-q" type="number" inputMode="numeric" value={diff} onChange={(e) => setDiff(e.target.value)} />
        </Field>
      </div>
      <Field label="Reason" htmlFor="adj-r">
        <Input id="adj-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Cycle count: 2 short in rack B4" autoFocus />
      </Field>
      <p className="text-[12px] text-muted">{actor.role === "owner" ? "As director, your correction is applied straight away." : "The director approves stock corrections before the ledger changes."}</p>
    </form>
  );
}

export function DecideAdjustmentDialog() {
  const d = useDialog("decide-adjustment");
  const data = useData();
  const act = useAct();
  const [comment, setComment] = useState("");
  const adj = d ? data.erp?.adjustments.find((a) => a.id === d.adjustmentId) : undefined;
  const item = adj ? data.erp?.items.find((i) => i.id === adj.itemId) : undefined;
  const who = adj ? data.users.find((u) => u.id === adj.requestedBy) : undefined;
  const decide = (decision: "approved" | "rejected") => {
    if (!adj) return;
    if (act(decideAdjustment, { adjustmentId: adj.id, decision, comment }).ok) {
      setComment("");
      close();
    }
  };
  return (
    <Modal
      open={!!d}
      onClose={close}
      title={adj ? `Approve ${adj.number}?` : "Stock correction"}
      icon={<SlidersHorizontal />}
      size="sm"
      footer={
        adj?.status === "pending" && (
          <>
            <Button variant="ghost" onClick={() => decide("rejected")}>
              <X /> Decline
            </Button>
            <Button variant="primary" onClick={() => decide("approved")}>
              <Check /> Approve
            </Button>
          </>
        )
      }
    >
      {adj && item && (
        <div className="space-y-3 text-[13px]">
          <p>
            <span className="num font-semibold">{adj.qty > 0 ? `+${adj.qty}` : adj.qty}</span> {item.name} in {adj.godown === "MS" ? "main stores" : "finished goods"}
          </p>
          <p className="text-muted">
            “{adj.reason}”, requested by {who?.first} on {fmtDate(adj.requestedAt)}.
          </p>
          {adj.status === "pending" ? (
            <Textarea className="min-h-[56px]" placeholder="Comment (required to decline)" value={comment} onChange={(e) => setComment(e.target.value)} />
          ) : (
            <Badge tone={adj.status === "approved" ? "ok" : "danger"}>{adj.status}</Badge>
          )}
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- credit hold, cancel order

export function ReleaseHoldDialog() {
  const d = useDialog("release-hold");
  return (
    <Modal open={!!d} onClose={close} title="Release credit hold" sub="The reason stays on the order's record." icon={<Unlock />} size="sm" footer={<Footer form="f-release" label="Release hold" />}>
      {d && <ReleaseForm key={d.soId} soId={d.soId} />}
    </Modal>
  );
}

function ReleaseForm({ soId }: { soId: Id }) {
  const data = useData();
  const now = useNow();
  const act = useAct();
  const so = data.erp!.salesOrders.find((s) => s.id === soId)!;
  const v = orderView(data, so, now);
  const [reason, setReason] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (act(releaseHold, { soId, reason }).ok) close();
  };
  return (
    <form id="f-release" onSubmit={submit} className="space-y-4">
      {v.hold && (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-[12.5px] text-ink-2">
          {v.account?.name} has {inr(v.hold.amount, "compact")} overdue ({v.hold.invoices.map((i) => i.number).join(", ")}, oldest {v.hold.days} days).
        </p>
      )}
      <Field label="Why release it?" htmlFor="rel-r">
        <Input id="rel-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Customer confirmed payment by Friday, cheque in hand" autoFocus />
      </Field>
    </form>
  );
}

export function CancelOrderDialog() {
  const d = useDialog("cancel-so");
  const data = useData();
  const act = useAct();
  const [reason, setReason] = useState("");
  const so = d ? data.erp?.salesOrders.find((s) => s.id === d.soId) : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (so && act(cancelOrder, { soId: so.id, reason }).ok) {
      setReason("");
      close();
    }
  };
  return (
    <Modal open={!!d} onClose={close} title={so ? `Cancel ${so.number}?` : "Cancel order"} sub="Planned work orders on it are cancelled too." icon={<Ban />} size="sm" footer={<Footer form="f-cancel" label="Cancel order" variant="danger" />}>
      <form id="f-cancel" onSubmit={submit}>
        <Field label="Reason" htmlFor="cx-r">
          <Input id="cx-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Customer postponed the project" autoFocus />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Tally export

export function TallyDialog() {
  const d = useDialog("tally");
  return (
    <Modal open={!!d} onClose={close} title="Export to Tally" sub="Sales vouchers in Tally's XML import format, with demo ledgers." icon={<FileCode />} size="lg" footer={<Footer form="f-tally" label="Download and mark exported" icon={<Download />} />}>
      {d && <TallyForm />}
    </Modal>
  );
}

function TallyForm() {
  const data = useData();
  const bp = useBlueprint();
  const act = useAct();
  const erp = data.erp!;
  const fresh = erp.invoices.filter((i) => i.exportedAt === null).sort((a, b) => a.issuedAt - b.issuedAt);
  const [picked, setPicked] = useState<Set<Id>>(() => new Set(fresh.map((i) => i.id)));
  const rows = fresh.filter((i) => picked.has(i.id)).map((invoice) => ({ invoice, party: data.accounts.find((a) => a.id === invoice.accountId)?.name ?? "Party", totals: invoiceTotals(invoice, data.workspace.state) }));
  const xml = useMemo(() => tallyXml(rows, bp.company.name), [rows, bp.company.name]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(exportToTally, { invoiceIds: rows.map((r) => r.invoice.id) });
    if (!o.ok) return;
    const url = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `tally-sales-${new Date().toISOString().slice(0, 10)}.xml` });
    a.click();
    URL.revokeObjectURL(url);
    close();
  };
  if (!fresh.length) return <p className="text-[13px] text-muted">Every invoice is already in Tally.</p>;
  return (
    <form id="f-tally" onSubmit={submit} className="space-y-4">
      <div className="flex items-center gap-2 text-[12.5px] text-muted">
        <Simulated /> The file is real XML in Tally&apos;s format; the ledgers and company are demo data.
      </div>
      <ul className="max-h-[200px] space-y-1 overflow-y-auto rounded-xl border border-line p-2">
        {fresh.map((i) => {
          const on = picked.has(i.id);
          return (
            <li key={i.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-[12.5px] hover:bg-surface-2">
                <input type="checkbox" checked={on} onChange={() => setPicked((s) => { const n = new Set(s); if (on) n.delete(i.id); else n.add(i.id); return n; })} className="size-4 accent-[var(--accent)]" />
                <span className="num font-mono text-[11.5px]">{i.number}</span>
                <span className="min-w-0 flex-1 truncate">{data.accounts.find((a) => a.id === i.accountId)?.name}</span>
                <span className="num">{inr(invoiceTotals(i, data.workspace.state).grand, "compact")}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <pre className="max-h-[220px] overflow-auto rounded-xl bg-[#0f1720] p-3 font-mono text-[11px] leading-relaxed text-[#c9f63f]">{xml.split("\n").slice(0, 40).join("\n")}{xml.split("\n").length > 40 ? "\n…" : ""}</pre>
    </form>
  );
}

/** Every operations dialog, as one lazily loaded unit (see DialogHost) */
export function ErpDialogs() {
  return (
    <>
      <BuyDialog />
      <ReceiveDialog />
      <DispatchDialog />
      <DeliverDialog />
      <PaymentDialog />
      <AdjustDialog />
      <DecideAdjustmentDialog />
      <ReleaseHoldDialog />
      <CancelOrderDialog />
      <TallyDialog />
    </>
  );
}
