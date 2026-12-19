"use client";
/**
 * Quote editor. The document is the editor: change quantities, rates and discounts in place, and GST,
 * round-off and the amount in words follow. Discount above your limit needs approval; issuing locks it.
 */
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft, Check, CircleX, Copy, FileClock, Info, Lock, MessageCircle, Plus, Printer, Search, Send, ShieldCheck, Trash, UserRoundCog,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, type MouseEvent } from "react";
import { decideApproval, issueQuote, requestApproval, updateQuote } from "@/domain/commands";
import { ago, fmtDate, fmtDateLong } from "@/domain/dates";
import { inWords, inr, num, pct, rupees } from "@/domain/money";
import { DISCOUNT_LIMIT, ROLE_LABEL, can, someoneWho } from "@/domain/policy";
import { approvalNeed, fingerprint, lineTotals, quoteLabel, quoteState, quoteTotals } from "@/domain/quote";
import { accountOf, approvalsFor, contactOf, dealOf, quotesOf, userOf } from "@/domain/selectors";
import type { Id, Quote, QuoteLine } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct, useIntent, useNav } from "@/lib/hooks";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { FactRow, QuoteBadge } from "../features/bits";
import { Badge } from "../ui/Badge";
import { Empty, NumberRoll } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, CardHead } from "../ui/Card";
import { Input, Select, Textarea } from "../ui/Field";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/Menu";

const STATES = ["Tamil Nadu", "Kerala", "Karnataka", "Andhra Pradesh", "Telangana", "Puducherry", "Maharashtra", "Gujarat", "Delhi", "West Bengal"];

export function QuoteEditorView() {
  const id = useSearchParams().get("id");
  const data = useData();
  const q = id ? data.quotes.find((x) => x.id === id) : undefined;
  if (!q) {
    return (
      <Card className="mx-auto mt-10 max-w-md">
        <Empty icon={<FileClock />} title="Quotation not found" action={<Link href="/quotes/" className="text-[13px] font-medium text-accent hover:underline">Back to quotations</Link>}>
          It may have been removed when the demo was reset.
        </Empty>
      </Card>
    );
  }
  return <Editor key={q.id} q={q} />;
}

function Editor({ q }: { q: Quote }) {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const act = useAct();
  const { openDeal, openQuote } = useNav();
  const v = bp.vocab;
  const deal = dealOf(data, q.dealId);
  const account = accountOf(data, q.accountId);
  const contact = deal ? contactOf(data, deal.contactId) : undefined;
  const t = quoteTotals(q, bp.company.state);
  const st = quoteState(q);
  const draft = q.status === "draft";
  const editable = draft && !!deal && can.editDeal(actor, deal);
  const owner = deal ? userOf(data, deal.ownerId) : undefined;

  const setLines = (lines: QuoteLine[]) => act(updateQuote, { quoteId: q.id, lines }).ok;
  const patchLine = (i: number, patch: Partial<QuoteLine>) => setLines(q.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link href="/quotes/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> {v.quotes}
        </Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-[13px] font-medium text-ink">{quoteLabel(q)}</span>
        <QuoteBadge q={q} />
        {deal && (
          <button onClick={() => openDeal(deal.id)} className="ml-auto text-[13px] font-medium text-accent hover:underline">
            Open {v.deal.toLowerCase()} #{deal.ref}
          </button>
        )}
      </div>

      {draft && !editable && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-warn/30 bg-warn-soft/60 px-4 py-2.5 text-[13px] text-ink-2">
          <Lock className="size-4 text-warn" />
          <span className="flex-1">
            View only. {owner ? `${owner.first} owns this ${v.deal.toLowerCase()}` : "Only the owner can edit it"}; managers can edit too.
          </span>
          <ActAs ids={[deal?.ownerId ?? "", someoneWho(data, ["manager"])?.id ?? ""]} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* the document */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <div id="print-root" className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            {draft && (
              <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
                <span className="display -rotate-[22deg] text-[140px] font-bold tracking-[0.2em] text-ink/[0.035] select-none">DRAFT</span>
              </div>
            )}
            <div className="relative px-5 py-6 sm:px-9 sm:py-8">
              <header className="flex flex-wrap items-start justify-between gap-6">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink text-[15px] font-bold text-brand">{bp.company.short.slice(0, 2).toUpperCase()}</span>
                  <div>
                    <p className="text-[15px] font-semibold text-ink">{bp.company.name}</p>
                    <p className="max-w-[300px] text-[12px] leading-relaxed text-muted">{bp.company.address}</p>
                    <p className="mt-0.5 font-mono text-[11.5px] text-muted">GSTIN {bp.company.gstin}</p>
                  </div>
                </div>
                <div className="w-full sm:w-auto sm:text-right">
                  <p className="display text-[26px] leading-none font-semibold tracking-tight text-ink">{v.quote}</p>
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={q.number ?? "draft"}
                      initial={{ opacity: 0, rotateX: -70 }}
                      animate={{ opacity: 1, rotateX: 0 }}
                      exit={{ opacity: 0, rotateX: 70 }}
                      transition={{ duration: 0.35 }}
                      className="mt-2 font-mono text-[14px] font-semibold text-ink"
                    >
                      {q.number ?? `DRAFT v${q.version}`}
                    </motion.p>
                  </AnimatePresence>
                  <dl className="mt-2 grid grid-cols-[auto_auto] justify-start gap-x-3 gap-y-0.5 text-[12px] sm:justify-end">
                    <dt className="text-muted">Date</dt>
                    <dd className="text-ink">{fmtDateLong(q.issuedAt ?? q.updatedAt)}</dd>
                    <dt className="text-muted">Valid until</dt>
                    <dd className="text-ink">
                      {editable ? (
                        <input
                          type="date"
                          aria-label="Valid until"
                          value={new Date(q.validUntilAt - new Date(q.validUntilAt).getTimezoneOffset() * 60_000).toISOString().slice(0, 10)}
                          onChange={(e) => e.target.value && act(updateQuote, { quoteId: q.id, validUntilAt: new Date(`${e.target.value}T23:59`).getTime() })}
                          className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-[12px] text-ink"
                        />
                      ) : (
                        fmtDateLong(q.validUntilAt)
                      )}
                    </dd>
                  </dl>
                </div>
              </header>

              <div className="my-6 h-[3px] rounded-full bg-[linear-gradient(90deg,var(--brand),color-mix(in_oklab,var(--brand)_25%,transparent)_70%,transparent)]" />

              <div className="grid gap-5 text-[12.5px] sm:grid-cols-3">
                <div>
                  <p className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">Bill to</p>
                  <p className="text-[13.5px] font-semibold text-ink">{account?.name}</p>
                  {contact && (
                    <p className="text-ink-2">
                      {contact.name}, {contact.title}
                    </p>
                  )}
                  <p className="text-muted">
                    {account?.city}, {account?.state}
                  </p>
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">Place of supply</p>
                  {editable ? (
                    <Select aria-label="Place of supply" value={q.placeOfSupply} onChange={(e) => act(updateQuote, { quoteId: q.id, placeOfSupply: e.target.value })} className="h-8 text-[13px]">
                      {[...new Set([q.placeOfSupply, ...STATES])].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </Select>
                  ) : (
                    <p className="text-[13px] font-medium text-ink">{q.placeOfSupply}</p>
                  )}
                  <p className="mt-1 text-muted">{t.interState ? "Other state: IGST applies" : "Same state: CGST + SGST"}</p>
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">Reference</p>
                  <p className="font-medium text-ink">{deal?.title}</p>
                  <p className="text-muted">
                    {v.deal} #{deal?.ref} · v{q.version} · by {userOf(data, q.createdBy)?.first}
                  </p>
                </div>
              </div>

              {/* lines */}
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[640px] text-[12.5px]">
                  <thead>
                    <tr className="border-y border-line bg-surface-2 text-[11px] font-semibold tracking-wide text-muted uppercase">
                      <th className="w-8 py-2 pl-2 text-left font-semibold">#</th>
                      <th className="py-2 text-left font-semibold">{v.product}</th>
                      <th className="w-[60px] py-2 text-right font-semibold">Qty</th>
                      <th className="w-[92px] py-2 text-right font-semibold">Rate ₹</th>
                      <th className="w-[58px] py-2 text-right font-semibold whitespace-nowrap">Disc %</th>
                      <th className="w-[92px] py-2 text-right font-semibold">Taxable</th>
                      <th className="w-[44px] py-2 text-right font-semibold">GST</th>
                      <th className="w-[104px] py-2 pr-2 text-right font-semibold">Amount</th>
                      {editable && <th className="w-8" />}
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                      {q.lines.map((l, i) => {
                        const lt = lineTotals(l);
                        return (
                          <motion.tr
                            key={l.id}
                            layout="position"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            className="group border-b border-line align-top"
                          >
                            <td className="num py-2.5 pl-2 text-muted">{i + 1}</td>
                            <td className="py-2.5 pr-3">
                              <p className="font-medium text-ink">{l.name}</p>
                              <p className="font-mono text-[11px] whitespace-nowrap text-muted" title="HSN/SAC code · unit">
                                {l.hsn} · {l.unit}
                              </p>
                            </td>
                            <td className="py-2 text-right">
                              {editable ? <NumCell key={`${l.id}q${l.qty}`} value={l.qty} label={`Quantity for ${l.name}`} onCommit={(n) => patchLine(i, { qty: n })} /> : <span className="num">{num(l.qty)}</span>}
                            </td>
                            <td className="py-2 text-right">
                              {editable ? (
                                <NumCell key={`${l.id}p${l.price}`} value={l.price / 100} label={`Rate for ${l.name}`} onCommit={(n) => patchLine(i, { price: rupees(n) })} wide />
                              ) : (
                                <span className="num">{inr(l.price, "exact").replace("₹", "")}</span>
                              )}
                            </td>
                            <td className="py-2 text-right">
                              {editable ? (
                                <NumCell key={`${l.id}d${l.discountPct}`} value={l.discountPct} label={`Discount for ${l.name}`} onCommit={(n) => patchLine(i, { discountPct: n })} />
                              ) : (
                                <span className="num">{l.discountPct ? pct(l.discountPct) : "-"}</span>
                              )}
                            </td>
                            <td className="num py-2.5 text-right text-ink-2">{inr(lt.taxable, "exact").replace("₹", "")}</td>
                            <td className="num py-2.5 text-right text-muted">{l.gst}%</td>
                            <td className="num py-2.5 pr-2 text-right font-semibold text-ink">{inr(lt.taxable + lt.tax, "exact").replace("₹", "")}</td>
                            {editable && (
                              <td className="py-2 text-right">
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  aria-label={`Remove ${l.name}`}
                                  className="opacity-40 group-hover:opacity-100"
                                  onClick={() => q.lines.length > 1 && setLines(q.lines.filter((_, k) => k !== i))}
                                  disabled={q.lines.length <= 1}
                                >
                                  <Trash />
                                </Button>
                              </td>
                            )}
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
              {editable && <AddLine q={q} onAdd={(l) => setLines([...q.lines, l])} />}

              {/* totals */}
              <div className="mt-6 flex flex-col-reverse gap-6 sm:flex-row sm:items-start sm:justify-between">
                <div className="max-w-[360px] text-[12px]">
                  <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">Amount in words</p>
                  <p className="mt-1 text-[13px] font-medium text-ink">{inWords(t.grand)}</p>
                  <table className="mt-4 w-full text-[11.5px]">
                    <thead>
                      <tr className="text-muted">
                        <th className="pb-1 text-left font-medium">GST rate</th>
                        <th className="pb-1 text-right font-medium">Taxable</th>
                        <th className="pb-1 text-right font-medium">Tax</th>
                      </tr>
                    </thead>
                    <tbody>
                      {t.byRate.map((r) => (
                        <tr key={r.rate} className="border-t border-line">
                          <td className="py-1 text-ink-2">{r.rate}%</td>
                          <td className="num py-1 text-right text-ink-2">{inr(r.taxable, "exact")}</td>
                          <td className="num py-1 text-right text-ink-2">{inr(r.tax, "exact")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <dl className="w-full space-y-1.5 text-[13px] sm:w-[300px]">
                  <Row k="Gross" v={inr(t.gross, "exact")} />
                  {t.discount > 0 && <Row k={`Discount (${pct(t.discountPct)})`} v={`− ${inr(t.discount, "exact")}`} />}
                  <Row k="Taxable value" v={inr(t.taxable, "exact")} strong />
                  {t.interState ? (
                    <Row k="IGST" v={inr(t.igst, "exact")} />
                  ) : (
                    <>
                      <Row k="CGST" v={inr(t.cgst, "exact")} />
                      <Row k="SGST" v={inr(t.sgst, "exact")} />
                    </>
                  )}
                  {t.roundOff !== 0 && <Row k="Round off" v={`${t.roundOff > 0 ? "+" : "−"} ${inr(Math.abs(t.roundOff), "exact")}`} />}
                  <div className="!mt-3 flex items-baseline justify-between rounded-xl bg-ink px-3.5 py-3 text-surface">
                    <dt className="text-[12.5px] font-medium opacity-80">Grand total</dt>
                    <dd className="num display text-[22px] font-semibold">
                      <NumberRoll value={t.grand} kind="inrFull" />
                    </dd>
                  </div>
                </dl>
              </div>

              {/* terms */}
              <div className="mt-7 grid gap-6 border-t border-line pt-5 sm:grid-cols-[1fr_220px]">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">Terms</p>
                  {editable ? <TermsField key={q.terms} q={q} /> : <p className="text-[12.5px] leading-relaxed whitespace-pre-line text-ink-2">{q.terms}</p>}
                </div>
                <div className="flex flex-col justify-end text-right text-[12px]">
                  <p className="text-muted">For {bp.company.name}</p>
                  <div className="mt-8 border-t border-dashed border-line-2 pt-1.5 text-muted">Authorised signatory</div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* side panel */}
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="relative px-5 pt-4 pb-5">
              <div aria-hidden className="aurora opacity-60" />
              <p className="relative text-[12px] font-medium text-muted">Grand total, with GST</p>
              <p className="display relative mt-1 text-[30px] leading-none font-semibold text-ink">
                <NumberRoll value={t.grand} kind="inrFull" />
              </p>
              <p className="num relative mt-2 text-[12.5px] text-muted">
                Taxable {inr(t.taxable, "compact")} + GST {inr(t.tax, "compact")} · {q.lines.length} line{q.lines.length === 1 ? "" : "s"}
              </p>
              <div className="relative mt-3 flex flex-wrap gap-1.5">
                <Badge tone={st.tone} dot>
                  {st.label}
                </Badge>
                {q.status === "issued" && q.validUntilAt < now && <Badge tone="danger">Validity passed</Badge>}
              </div>
            </div>
          </Card>

          <ApprovalCard q={q} discountPct={t.discountPct} editable={editable} />
          <ActionsCard q={q} grand={t.grand} editable={editable} />

          <Card>
            <CardHead title="Versions" sub="Each issued version stays on file, unchanged" />
            <ul className="px-3 pb-3">
              {quotesOf(data, q.dealId).map((x) => (
                <li key={x.id}>
                  <button
                    onClick={() => x.id !== q.id && openQuote(x.id)}
                    className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left", x.id === q.id ? "bg-accent-soft/70" : "hover:bg-surface-2")}
                  >
                    <span className="num grid size-7 place-items-center rounded-lg bg-surface-3 text-[12px] font-semibold text-ink-2">v{x.version}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[12.5px] text-ink">{quoteLabel(x)}</span>
                      <span className="block text-[11.5px] text-muted">{ago(x.updatedAt, now)}</span>
                    </span>
                    <QuoteBadge q={x} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHead title="History" sub="From the ledger" />
            <ol className="px-5 pb-3">
              {data.facts
                .filter((f) => f.entityId === q.id)
                .sort((a, b) => b.at - a.at)
                .slice(0, 8)
                .map((f, i, all) => (
                  <FactRow key={f.id} f={f} data={data} now={now} last={i === all.length - 1} />
                ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={cn(strong ? "font-medium text-ink" : "text-muted")}>{k}</dt>
      <dd className={cn("num", strong ? "font-semibold text-ink" : "text-ink-2")}>{v}</dd>
    </div>
  );
}

/** Number cell: edit freely, commit on Enter or blur, Esc cancels. Remounted (by key) when the stored value changes. */
function NumCell({ value, label, onCommit, wide }: { value: number; label: string; onCommit: (n: number) => boolean; wide?: boolean }) {
  const [draft, setDraft] = useState(String(value));
  const commit = () => {
    const n = Number(draft.replace(/,/g, ""));
    if (!draft.trim() || !Number.isFinite(n)) return setDraft(String(value));
    if (n !== value && !onCommit(n)) setDraft(String(value));
  };
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(String(value));
          e.currentTarget.blur();
        }
      }}
      className={cn(
        "num h-8 rounded-md border border-transparent bg-surface-2 px-2 text-right text-[12.5px] text-ink transition outline-none hover:border-line-2 focus:border-accent focus:bg-surface focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--brand)_40%,transparent)]",
        wide ? "w-[84px]" : "w-[52px]",
      )}
    />
  );
}

function AddLine({ q, onAdd }: { q: Quote; onAdd: (l: QuoteLine) => void }) {
  const data = useData();
  const bp = useBlueprint();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState("");
  const list = useMemo(() => {
    const needle = s.trim().toLowerCase();
    return data.products.filter((p) => p.active && (!needle || `${p.name} ${p.code} ${p.category}`.toLowerCase().includes(needle)));
  }, [data.products, s]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12.5px] font-medium text-accent hover:bg-accent-soft">
          <Plus className="size-4" /> Add {bp.vocab.product.toLowerCase()}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px] p-0">
        <div className="relative border-b border-line p-2">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-faint" />
          <Input autoFocus aria-label="Search the catalogue" value={s} onChange={(e) => setS(e.target.value)} placeholder="Search the catalogue" className="h-8 pl-8 text-[13px]" />
        </div>
        <ul className="max-h-[300px] overflow-y-auto p-1">
          {list.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => {
                  onAdd({ id: `nl${q.lines.length}${Date.now().toString(36)}`, productId: p.id, name: p.name, hsn: p.hsn, unit: p.unit, qty: 1, price: p.price, discountPct: 0, gst: p.gst });
                  setOpen(false);
                  setS("");
                }}
                className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink">{p.name}</span>
                  <span className="block truncate text-[11.5px] text-muted">
                    {p.code} · {p.category} · GST {p.gst}%
                  </span>
                </span>
                <span className="num text-[12.5px] font-semibold text-ink-2">{inr(p.price, "compact")}</span>
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="px-3 py-6 text-center text-[12.5px] text-muted">No active {bp.vocab.products.toLowerCase()} match.</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function TermsField({ q }: { q: Quote }) {
  const act = useAct();
  const [terms, setTerms] = useState(q.terms);
  return (
    <Textarea
      aria-label="Terms"
      value={terms}
      onChange={(e) => setTerms(e.target.value)}
      onBlur={() => terms !== q.terms && act(updateQuote, { quoteId: q.id, terms })}
      className="min-h-[96px] text-[12.5px]"
    />
  );
}

/** "Try it as someone else" buttons, for permission walls in the demo */
function ActAs({ ids }: { ids: Id[] }) {
  const data = useData();
  const actor = useActor();
  const intent = useIntent();
  const people = [...new Set(ids)].map((id) => userOf(data, id)).filter((u) => u && u.id !== actor.id);
  return (
    <>
      {people.map((u) => (
        <Button key={u!.id} size="xs" variant="secondary" onClick={() => intent({ type: "switch-user", userId: u!.id })}>
          <UserRoundCog /> Act as {u!.first}
        </Button>
      ))}
    </>
  );
}

function ApprovalCard({ q, discountPct, editable }: { q: Quote; discountPct: number; editable: boolean }) {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const act = useAct();
  const [note, setNote] = useState("");
  const [comment, setComment] = useState("");
  const need = approvalNeed(q, actor, bp.company.state);
  const a = q.approval;
  const pending = a?.status === "pending";
  const current = !!a && a.hash === fingerprint(q);
  const mayDecide = approvalsFor(data, actor).some((x) => x.id === q.id);
  const requester = a ? userOf(data, a.requestedBy) : undefined;
  const approver = a?.approverId ? userOf(data, a.approverId) : undefined;
  const deciders = data.users.filter((u) => u.id !== a?.requestedBy && can.approve(u, a?.discountPct ?? discountPct));
  const limit = DISCOUNT_LIMIT[actor.role];
  if (q.status !== "draft" && !a) return null;

  const scale = Math.max(15, Math.ceil(discountPct / 5) * 5);
  return (
    <Card>
      <CardHead icon={<ShieldCheck />} title="Discount approval" sub={`Limits: executive 5%, manager 12%, director any`} />
      <div className="px-5 pb-5">
        <div className="flex items-baseline justify-between text-[12.5px]">
          <span className="text-muted">Discount on this {bp.vocab.quote.toLowerCase()}</span>
          <span className="num text-[15px] font-semibold text-ink">{pct(discountPct)}</span>
        </div>
        <div className="relative mt-2 h-2 rounded-full bg-surface-3">
          <motion.div
            className={cn("absolute inset-y-0 left-0 origin-left rounded-full", discountPct > limit ? "bg-warn" : "bg-[var(--viz-1)]")}
            style={{ width: `${Math.min(100, (discountPct / scale) * 100)}%` }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.6 }}
          />
          {limit < 100 && (
            <span className="absolute -top-1 h-4 w-[2px] rounded bg-ink" style={{ left: `${Math.min(100, (limit / scale) * 100)}%` }} aria-hidden>
              <span className="absolute top-4 left-1/2 -translate-x-1/2 text-[10.5px] whitespace-nowrap text-muted">your limit {limit}%</span>
            </span>
          )}
        </div>
        <div className="mt-7 text-[12.5px]">
          {q.status === "draft" && !pending && !need.needed && (!a || a.status !== "rejected") && (
            <p className="flex items-start gap-2 text-ink-2">
              <Check className="mt-0.5 size-4 shrink-0 text-accent" />
              {a?.status === "approved" && current ? (
                <span>
                  Approved by <b className="font-semibold text-ink">{approver?.first}</b> {a.decidedAt ? ago(a.decidedAt, now) : ""}. {a.comment && `“${a.comment}”`}
                </span>
              ) : (
                <span>Within your limit. You can issue it.</span>
              )}
            </p>
          )}

          {q.status === "draft" && pending && current && (
            <div className="space-y-2.5">
              <p className="flex items-start gap-2 text-ink-2">
                <span className="relative mt-1 flex size-2.5 shrink-0">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-violet opacity-60" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-violet" />
                </span>
                <span>
                  <b className="font-semibold text-ink">{requester?.first}</b> asked for {pct(a!.discountPct)} {ago(a!.requestedAt, now)}.
                  {a!.note && <span className="mt-1 block rounded-lg bg-surface-2 px-2.5 py-1.5 text-ink-2">“{a!.note}”</span>}
                </span>
              </p>
              {mayDecide ? (
                <>
                  <Input aria-label="Comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comment (needed to decline)" className="h-8 text-[13px]" />
                  <div className="flex gap-2">
                    <Button size="sm" variant="primary" className="flex-1" onClick={() => act(decideApproval, { quoteId: q.id, decision: "approved", comment })}>
                      <Check /> Approve
                    </Button>
                    <Button size="sm" variant="secondary" className="flex-1" onClick={() => act(decideApproval, { quoteId: q.id, decision: "rejected", comment })}>
                      <CircleX /> Decline
                    </Button>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-line-2 px-3 py-2.5">
                  <p className="text-muted">
                    {actor.id === a!.requestedBy ? "You can't approve your own request." : `Your limit (${limit}%) is below this discount.`} Who can decide:{" "}
                    {deciders.map((u) => u.first).join(", ")}.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <ActAs ids={deciders.map((u) => u.id)} />
                  </div>
                </div>
              )}
            </div>
          )}

          {q.status === "draft" && ((pending && !current) || (a?.status === "approved" && !current)) && (
            <p className="mb-2.5 flex items-start gap-2 text-warn">
              <Info className="mt-0.5 size-4 shrink-0" /> The {bp.vocab.quote.toLowerCase()} changed after the {pending ? "request" : "approval"}, so it no longer applies. Ask again for what will actually be issued.
            </p>
          )}
          {q.status === "draft" && a?.status === "rejected" && (
            <p className="mb-2.5 flex items-start gap-2 text-danger">
              <CircleX className="mt-0.5 size-4 shrink-0" />
              <span>
                Declined by {approver?.first}
                {a.comment ? `: “${a.comment}”` : "."} Lower the discount, or ask again with a reason.
              </span>
            </p>
          )}

          {q.status === "draft" && need.needed && !(pending && current) && (
            <div className="space-y-2">
              {!(a && (!current || a.status === "rejected")) && (
                <p className="flex items-start gap-2 text-ink-2">
                  <Info className="mt-0.5 size-4 shrink-0 text-warn" /> {pct(discountPct)} is above your {limit}% limit, so a manager approves it before it can be issued.
                </p>
              )}
              {editable && (
                <>
                  <Input aria-label="Reason for the discount" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why this discount? (helps the approver)" className="h-8 text-[13px]" />
                  <Button size="sm" variant="ink" className="w-full" onClick={() => act(requestApproval, { quoteId: q.id, note })}>
                    <Send /> Request approval
                  </Button>
                </>
              )}
            </div>
          )}

          {q.status !== "draft" && a && (
            <p className="flex items-start gap-2 text-ink-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>
                {a.status === "approved" ? "Approved" : a.status === "rejected" ? "Declined" : "Requested"} {approver ? `by ${approver.first}` : ""} for {pct(a.discountPct)}, requested by {requester?.first} ({ROLE_LABEL[requester?.role ?? "exec"]}).
              </span>
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

function ActionsCard({ q, grand, editable }: { q: Quote; grand: number; editable: boolean }) {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const act = useAct();
  const intent = useIntent();
  const v = bp.vocab;
  const account = accountOf(data, q.accountId);
  const need = approvalNeed(q, actor, bp.company.state);
  const summary = `${bp.company.name}\n${v.quote} ${quoteLabel(q)} for ${account?.name}\nTotal ${inr(grand)} including GST\nValid until ${fmtDate(q.validUntilAt)}`;

  const issue = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const o = act(issueQuote, { quoteId: q.id });
    if (o.ok) useUi.getState().celebrate(r.left + r.width / 2, r.top + r.height / 2);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      useUi.getState().push({ kind: "ok", title: "Summary copied", detail: "Paste it into an email or message.", duration: 3000 });
    } catch {
      useUi.getState().push({ kind: "info", title: "Couldn't copy", detail: "Your browser blocked the clipboard.", duration: 3500 });
    }
  };

  return (
    <Card>
      <CardHead title={q.status === "draft" ? "Issue" : "Share"} sub={q.status === "draft" ? `Issuing numbers it, locks it and moves the ${v.deal.toLowerCase()} to ${bp.stages.proposal}` : "The issued version is final; changes start a new version"} />
      <div className="space-y-2 px-5 pb-5">
        {q.status === "draft" && (
          <Button size="lg" variant="primary" className="w-full" onClick={issue} disabled={!editable || need.needed || q.lines.length === 0}>
            <Send /> Issue {v.quote.toLowerCase()}
          </Button>
        )}
        {q.status === "draft" && need.needed && <p className="text-center text-[11.5px] text-muted">Waiting for the discount approval above.</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer /> Print / PDF
          </Button>
          <Button variant="secondary" onClick={copy}>
            <Copy /> Copy summary
          </Button>
        </div>
        {q.status !== "draft" && (
          <Button variant="secondary" className="w-full" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, "_blank", "noopener,noreferrer")}>
            <MessageCircle /> Share on WhatsApp
          </Button>
        )}
        {(q.status === "issued" || q.status === "declined") && (
          <Button variant="ink" className="w-full" onClick={() => intent({ type: "new-quote", dealId: q.dealId })}>
            <Plus /> Start a new version
          </Button>
        )}
      </div>
    </Card>
  );
}
