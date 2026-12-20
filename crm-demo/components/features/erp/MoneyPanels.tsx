"use client";
import { MapPin, Navigation, Printer, ReceiptText, Truck } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { invoiceStatus, paidOn } from "@/domain/erp/billing";
import { shipmentView } from "@/domain/erp/selectors";
import { fmtDate, fmtDateLong, fmtTime, relDay } from "@/domain/dates";
import { inWords, inr, num } from "@/domain/money";
import type { Invoice } from "@/domain/erp/types";
import { cn } from "@/lib/cn";
import { useIntent } from "@/lib/hooks";
import { useBlueprint, useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { DocChip, Simulated } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Meter } from "../../ui/Bits";
import { Section } from "../bits";
import { Facts, MiniTable, NotFound, PanelShell, Timeline } from "./panelBits";

// ---------------------------------------------------------------- shipment

export function ShipmentPanel({ id }: { id: string }) {
  const data = useData();
  const now = useNow();
  const run = useIntent();
  const v = useMemo(() => {
    const sh = data.erp?.shipments.find((s) => s.id === id);
    return sh ? shipmentView(data, sh, now) : null;
  }, [data, id, now]);
  if (!v) return <NotFound what="Shipment" />;
  const { sh, so } = v;
  const erp = data.erp!;
  const goods = sh.mode === "goods";
  const status = sh.status === "packed" ? (v.hold ? { label: "On credit hold", tone: "danger" as const } : { label: "Packed, ready to dispatch", tone: "accent" as const }) : sh.status === "dispatched" ? { label: v.arrived ? "Arrived at the customer" : "On the road", tone: "info" as const } : { label: "Delivered", tone: "ok" as const };

  return (
    <PanelShell
      icon={<Truck />}
      eyebrow={
        <span className="flex items-center gap-2">
          Shipment <span className="font-mono text-ink-2">{sh.number}</span>
        </span>
      }
      title={v.account?.name}
      sub={
        <span className="flex flex-wrap items-center gap-2">
          <DocChip number={so.number} />
          {v.account?.city}, {v.account?.state} {v.interState && <Badge tone="info">Inter-state · IGST</Badge>}
        </span>
      }
      badges={<Badge tone={status.tone} dot>{status.label}</Badge>}
    >
      <Facts
        className="mt-4"
        items={[
          ["Goods value", inr(v.value, "compact")],
          ["Packed", `${fmtDate(sh.packedAt)}, ${fmtTime(sh.packedAt)}`],
          ["Vehicle", sh.vehicle || "—"],
          ["Driver", sh.driver || "—"],
          ["E-way bill", sh.ewayBill ? <span key="e" className="flex items-center gap-1.5 font-mono text-[12px]">{sh.ewayBill}</span> : goods && sh.status === "packed" ? "On dispatch, if over ₹50,000" : "Not needed"],
          ["Invoice", v.invoice ? <DocChip key="i" number={v.invoice.number} /> : "Raised on dispatch"],
        ]}
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {sh.status === "packed" &&
          (v.hold ? (
            <Button variant="secondary" onClick={() => run({ type: "release-hold", soId: so.id })}>
              Release hold…
            </Button>
          ) : (
            <Button variant="primary" onClick={() => run({ type: "dispatch", shipmentId: sh.id })}>
              <Truck /> Dispatch with invoice
            </Button>
          ))}
        {sh.status === "dispatched" && !v.arrived && (
          <Button variant="secondary" onClick={() => run({ type: "advance-shipment", shipmentId: sh.id })}>
            <Navigation /> Next checkpoint
          </Button>
        )}
        {sh.status === "dispatched" && (
          <Button variant={v.arrived ? "primary" : "ghost"} onClick={() => run({ type: "deliver", shipmentId: sh.id })}>
            <MapPin /> Confirm delivery
          </Button>
        )}
        {goods && sh.status !== "packed" && (
          <Link
            href={`/dispatch/?ship=${encodeURIComponent(sh.number)}`}
            className="inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-[13.5px] font-medium text-ink-2 transition hover:bg-surface-3 hover:text-ink"
          >
            <Navigation className="size-4" /> Watch the journey
          </Link>
        )}
      </div>

      {goods && sh.checkpoints.length > 0 && (
        <Section title={<span className="flex items-center gap-2">Journey <Simulated /></span>}>
          <Meter value={v.progress * 100} tone="info" label="Journey progress" />
          <ol className="mt-3">
            {sh.checkpoints.map((c, k) => (
              <li key={c.place} className="relative flex gap-3 pb-3 last:pb-0">
                {k < sh.checkpoints.length - 1 && <span aria-hidden className={cn("absolute top-5 bottom-0 left-[7px] w-[2px]", c.at ? "bg-info" : "bg-line")} />}
                <span className={cn("relative mt-1 size-4 shrink-0 rounded-full border-2", c.at ? "border-info bg-info" : "border-line-2 bg-surface")} />
                <div className="min-w-0">
                  <p className={cn("text-[13px] font-medium", c.at ? "text-ink" : "text-muted")}>{c.place}</p>
                  <p className="text-[11.5px] text-muted">{c.at ? `${relDay(c.at, now)}, ${fmtTime(c.at)}` : k === sh.checkpoints.length - 1 && v.etaAt ? `ETA ${relDay(v.etaAt, now).toLowerCase()}, ${fmtTime(v.etaAt)}` : "Ahead"}</p>
                </div>
              </li>
            ))}
          </ol>
          {sh.status === "delivered" && <p className="mt-2 text-[12.5px] text-ink-2">Signed by {sh.receivedBy}, {fmtDate(sh.deliveredAt!)}.</p>}
        </Section>
      )}

      <Section title="Contents">
        <MiniTable
          head={["Item", "Qty", "From"]}
          rows={sh.lines.map((l) => {
            const item = erp.items.find((i) => i.id === l.itemId)!;
            return [<span key="n" className="font-medium text-ink">{item.name}</span>, `${num(l.qty)} ${item.unit}`, l.godown ?? "service"];
          })}
        />
      </Section>
      <Timeline ids={[sh.id, ...(v.invoice ? [v.invoice.id] : [])]} />
    </PanelShell>
  );
}

// ---------------------------------------------------------------- invoice

export function InvoicePanel({ id }: { id: string }) {
  const data = useData();
  const now = useNow();
  const run = useIntent();
  const inv = data.erp?.invoices.find((i) => i.id === id);
  if (!inv) return <NotFound what="Invoice" />;
  const erp = data.erp!;
  const s = invoiceStatus(erp, inv, data.workspace.state, now);
  const account = data.accounts.find((a) => a.id === inv.accountId);
  const so = erp.salesOrders.find((x) => x.id === inv.soId);
  const receipts = erp.receipts.filter((r) => r.allocations.some((a) => a.invoiceId === inv.id));

  return (
    <PanelShell
      icon={<ReceiptText />}
      eyebrow={
        <span className="flex items-center gap-2">
          Tax invoice <span className="font-mono text-ink-2">{inv.number}</span>
        </span>
      }
      title={account?.name}
      sub={
        <span className="flex flex-wrap items-center gap-2">
          {so && <DocChip number={so.number} />} Issued {fmtDate(inv.issuedAt)} · due {fmtDate(inv.dueAt)}
        </span>
      }
      badges={
        <>
          <Badge tone={s.tone === "neutral" ? "neutral" : s.tone} dot>
            {s.label}
          </Badge>
          <Badge tone={inv.exportedAt ? "neutral" : "violet"}>{inv.exportedAt ? `In Tally since ${fmtDate(inv.exportedAt)}` : "Not in Tally yet"}</Badge>
        </>
      }
      actions={
        <Button variant="ghost" size="icon-sm" aria-label="Print invoice" onClick={() => window.print()}>
          <Printer />
        </Button>
      }
    >
      <Facts
        className="mt-4"
        items={[
          ["Invoice total", inr(s.totals.grand)],
          ["Received", inr(s.paid)],
          ["Outstanding", <span key="o" className={cn(s.key === "overdue" && "text-danger")}>{inr(s.outstanding)}</span>],
        ]}
      />
      {s.outstanding > 0 && (
        <div className="mt-4">
          <Button variant="primary" onClick={() => run({ type: "record-payment", invoiceId: inv.id })}>
            Record payment
          </Button>
        </div>
      )}
      <Section title="Invoice">
        <InvoiceSheet inv={inv} />
      </Section>
      {receipts.length > 0 && (
        <Section title="Payments">
          <ul className="space-y-1.5">
            {receipts.map((r) => (
              <li key={r.id} className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2 text-[12.5px]">
                <span className="num font-mono text-[11.5px] text-ink-2">{r.number}</span>
                <span className="min-w-0 flex-1 truncate text-ink-2">
                  {fmtDate(r.receivedAt)} · {r.mode} · {r.ref}
                </span>
                <span className="num font-medium">{inr(r.allocations.filter((a) => a.invoiceId === inv.id).reduce((x, a) => x + a.amount, 0))}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Timeline ids={[inv.id, ...receipts.map((r) => r.id)]} />
    </PanelShell>
  );
}

/** The GST tax invoice as a printable sheet (real table markup, so print keeps reading order) */
export function InvoiceSheet({ inv }: { inv: Invoice }) {
  const data = useData();
  const bp = useBlueprint();
  const now = useNow();
  const s = invoiceStatus(data.erp!, inv, data.workspace.state, now);
  const t = s.totals;
  const account = data.accounts.find((a) => a.id === inv.accountId);
  const inter = t.igst > 0;
  return (
    <article className="print-area rounded-xl border border-line bg-white p-5 text-[12px] text-[#0f1720] shadow-xs">
      <header className="flex items-start justify-between gap-4 border-b border-[#e3e8ec] pb-3">
        <div>
          <p className="text-[14px] font-semibold">{bp.company.name}</p>
          <p className="text-[#5f6b77]">{bp.company.address}</p>
          <p className="text-[#5f6b77]">GSTIN {bp.company.gstin} (sample)</p>
        </div>
        <div className="text-right">
          <p className="text-[13px] font-semibold tracking-wide uppercase">Tax invoice</p>
          <p className="font-mono">{inv.number}</p>
          <p className="text-[#5f6b77]">{fmtDateLong(inv.issuedAt)}</p>
        </div>
      </header>
      <div className="grid grid-cols-2 gap-4 border-b border-[#e3e8ec] py-3">
        <div>
          <p className="text-[10.5px] font-semibold text-[#5f6b77] uppercase">Bill to</p>
          <p className="font-medium">{account?.name}</p>
          <p className="text-[#5f6b77]">
            {account?.city}, {account?.state}
          </p>
        </div>
        <div className="text-right">
          <p>Place of supply: {inv.placeOfSupply}</p>
          <p>Due: {fmtDate(inv.dueAt)}</p>
          {inv.ewayBill && (
            <p className="mt-0.5 inline-flex items-center gap-1.5">
              E-way bill {inv.ewayBill} <Simulated />
            </p>
          )}
        </div>
      </div>
      <table className="mt-2 w-full">
        <thead className="text-[10.5px] text-[#5f6b77] uppercase">
          <tr className="border-b border-[#e3e8ec]">
            <th className="py-1.5 text-left font-semibold">Item</th>
            <th className="py-1.5 text-left font-semibold">HSN</th>
            <th className="py-1.5 text-right font-semibold">Qty</th>
            <th className="py-1.5 text-right font-semibold">Rate</th>
            <th className="py-1.5 text-right font-semibold">GST</th>
            <th className="py-1.5 text-right font-semibold">Taxable</th>
          </tr>
        </thead>
        <tbody>
          {inv.lines.map((l) => (
            <tr key={l.id} className="border-b border-[#eef2f5] align-top">
              <td className="py-1.5 pr-2">{l.name}{l.discountPct ? <span className="block text-[10.5px] text-[#5f6b77]">{l.discountPct}% discount</span> : null}</td>
              <td className="py-1.5 font-mono">{l.hsn}</td>
              <td className="num py-1.5 text-right">{num(l.qty)} {l.unit}</td>
              <td className="num py-1.5 text-right">{inr(l.price)}</td>
              <td className="num py-1.5 text-right">{l.gst}%</td>
              <td className="num py-1.5 text-right">{inr(Math.round(l.qty * l.price * (1 - l.discountPct / 100)))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <p className="max-w-[300px] text-[11px] text-[#5f6b77]">{inWords(t.grand)}</p>
        <dl className="w-[230px] space-y-0.5">
          <div className="flex justify-between"><dt>Taxable value</dt><dd className="num">{inr(t.taxable)}</dd></div>
          {inter ? (
            <div className="flex justify-between"><dt>IGST</dt><dd className="num">{inr(t.igst)}</dd></div>
          ) : (
            <>
              <div className="flex justify-between"><dt>CGST</dt><dd className="num">{inr(t.cgst)}</dd></div>
              <div className="flex justify-between"><dt>SGST</dt><dd className="num">{inr(t.sgst)}</dd></div>
            </>
          )}
          {t.roundOff !== 0 && <div className="flex justify-between text-[#5f6b77]"><dt>Round off</dt><dd className="num">{inr(t.roundOff)}</dd></div>}
          <div className="flex justify-between border-t border-[#0f1720] pt-1 text-[13px] font-semibold"><dt>Total</dt><dd className="num">{inr(t.grand)}</dd></div>
          {paidOn(data.erp!, inv.id) > 0 && <div className="flex justify-between text-[#5f6b77]"><dt>Received</dt><dd className="num">{inr(paidOn(data.erp!, inv.id))}</dd></div>}
        </dl>
      </div>
      <p className="mt-4 border-t border-[#e3e8ec] pt-2 text-[10.5px] text-[#97a3ae]">Demo document with fictional data. Not a valid tax invoice.</p>
    </article>
  );
}
