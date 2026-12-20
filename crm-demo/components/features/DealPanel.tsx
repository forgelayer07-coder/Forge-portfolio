"use client";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarClock, Check, ChevronRight, Ellipsis, Flag, Mail, Phone, Plus, RotateCcw, UserRoundCog, X, CircleX, Zap, FileText, ShoppingBag,
} from "lucide-react";
import { orderFromDeal } from "@/domain/erp/commands";
import { orderForDeal, orderView } from "@/domain/erp/selectors";
import { OrderTracker } from "../ops/bits";
import { useMemo, useState, type MouseEvent } from "react";
import { completeActivity, moveStage, rescheduleActivity, settlePromise, snoozeOptions, updateDeal } from "@/domain/commands";
import { fmtDate, fmtDateLong, relDay } from "@/domain/dates";
import { inr, rupees } from "@/domain/money";
import { can } from "@/domain/policy";
import { quoteLabel, quoteTotals } from "@/domain/quote";
import { accountOf, contactOf, dealOf, factsOf, promisesOf, quotesOf, stalledDeals, userOf, weighted } from "@/domain/selectors";
import { PROBABILITY, isOpen, missingQualification } from "@/domain/stages";
import type { StageId } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct, useIntent, useNav } from "@/lib/hooks";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Empty, Tabs } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Input } from "../ui/Field";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Tip } from "../ui/Menu";
import { ActivityBubble, FactRow, QuoteBadge, Section, StageChip, StageStepper, fromLocalInput, suggestNext, toLocalInput } from "./bits";

type Tab = "thread" | "details" | "quotes" | "promises";

export function DealPanel({ id }: { id: string }) {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const act = useAct();
  const intent = useIntent();
  const { closeDrawer, openAccount, openQuote } = useNav();
  const [tab, setTab] = useState<Tab>("thread");
  const [editing, setEditing] = useState(false);
  const deal = dealOf(data, id);
  const v = bp.vocab;

  const derived = useMemo(() => {
    if (!deal) return null;
    return {
      account: accountOf(data, deal.accountId),
      contact: contactOf(data, deal.contactId),
      owner: userOf(data, deal.ownerId),
      quotes: quotesOf(data, deal.id),
      promises: promisesOf(data, deal.id),
      facts: factsOf(data, deal.id),
      planned: data.activities.filter((a) => a.dealId === deal.id && !a.doneAt).sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0)),
      stall: stalledDeals(data, now).find((s) => s.deal.id === deal.id),
      next: suggestNext(data, deal, bp, now),
    };
  }, [data, deal, bp, now]);

  if (!deal || !derived) {
    return (
      <div className="grid h-full place-items-center">
        <Empty icon={<CircleX />} title={`${v.deal} not found`} action={<Button onClick={closeDrawer}>Close</Button>}>
          It may have been removed when the demo was reset.
        </Empty>
      </div>
    );
  }
  const { account, contact, owner, quotes, promises, facts, planned, stall, next } = derived;
  const editable = can.editDeal(actor, deal);
  const open = isOpen(deal.stage);

  const pick = (s: StageId, el: HTMLElement) => {
    if (s === deal.stage) return;
    if (s === "won") {
      const r = el.getBoundingClientRect();
      act(moveStage, { dealId: deal.id, to: "won" }, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      return;
    }
    act(moveStage, { dealId: deal.id, to: s });
  };

  const runNext = (e: MouseEvent<HTMLButtonElement>) => {
    const a = next.action?.run;
    if (!a) return;
    if (a === "log") useUi.getState().open({ type: "activity", dealId: deal.id, mode: "log" });
    else if (a === "plan") useUi.getState().open({ type: "activity", dealId: deal.id, mode: "plan" });
    else if (a === "qualify") useUi.getState().open({ type: "qualify", dealId: deal.id });
    else if (a === "quote") intent({ type: "new-quote", dealId: deal.id });
    else if (a === "open-quote" && next.quote) openQuote(next.quote.id);
    else if (a === "won") {
      const r = e.currentTarget.getBoundingClientRect();
      act(moveStage, { dealId: deal.id, to: "won" }, { x: r.left + r.width / 2, y: r.top });
    } else if (a === "reopen") act(moveStage, { dealId: deal.id, to: "negotiation" });
  };

  return (
    <div className="flex h-full flex-col">
      {/* header */}
      <div className="relative shrink-0 border-b border-line px-5 pt-4 pb-4">
        <div className="flex items-center gap-2">
          <button onClick={() => account && openAccount(account.id)} className="group flex min-w-0 items-center gap-2.5 rounded-lg pr-2 text-left">
            <OrgMark name={account?.name ?? "?"} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold text-ink group-hover:underline">{account?.name}</span>
              <span className="block truncate text-[11.5px] text-muted">
                {account?.segment} · {account?.city}
              </span>
            </span>
          </button>
          <span className="ml-auto font-mono text-[12px] text-muted">#{deal.ref}</span>
          <Menu>
            <MenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More actions">
                <Ellipsis />
              </Button>
            </MenuTrigger>
            <MenuContent>
              <MenuItem icon={<UserRoundCog />} onSelect={() => useUi.getState().open({ type: "reassign", dealId: deal.id })}>
                Reassign…
              </MenuItem>
              <MenuItem icon={<Flag />} onSelect={() => useUi.getState().open({ type: "promise", dealId: deal.id })}>
                Add promise
              </MenuItem>
              <MenuSeparator />
              {open ? (
                <MenuItem danger icon={<CircleX />} onSelect={() => useUi.getState().open({ type: "lost", dealId: deal.id })}>
                  Mark as {bp.stages.lost.toLowerCase()}…
                </MenuItem>
              ) : (
                <MenuItem icon={<RotateCcw />} onSelect={() => act(moveStage, { dealId: deal.id, to: "negotiation" })}>
                  Reopen
                </MenuItem>
              )}
            </MenuContent>
          </Menu>
          <Button variant="ghost" size="icon-sm" onClick={closeDrawer} aria-label="Close">
            <X />
          </Button>
        </div>

        <h2 className="display mt-3 text-[22px] leading-tight font-semibold text-ink">{deal.title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
          <span className="num display text-[20px] font-semibold text-ink">{inr(deal.value)}</span>
          <span className="text-muted">
            Close <b className="font-medium text-ink-2">{fmtDate(deal.expectedCloseAt)}</b>
            {open && <span className={cn(deal.expectedCloseAt < now && "text-danger")}> ({relDay(deal.expectedCloseAt, now).toLowerCase()})</span>}
          </span>
          {owner && (
            <Tip label={deal.assignedReason}>
              <span className="inline-flex items-center gap-1.5 text-ink-2">
                <Avatar user={owner} size="xs" /> {owner.first}
              </span>
            </Tip>
          )}
          {editable && open && (
            <button onClick={() => setEditing((x) => !x)} className="text-[12.5px] font-medium text-accent hover:underline">
              {editing ? "Cancel" : "Edit"}
            </button>
          )}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <StageChip stage={deal.stage} bp={bp} />
          <Badge>{deal.source}</Badge>
          {open && <Badge tone="neutral">{PROBABILITY[deal.stage]}% · weighted {inr(weighted(deal), "compact")}</Badge>}
          {stall && <Badge tone="warn" dot>{stall.reasons[0]}</Badge>}
        </div>
        <AnimatePresence initial={false}>{editing && <EditDeal key="edit" dealId={deal.id} rev={deal.rev} title={deal.title} value={deal.value} closeAt={deal.expectedCloseAt} onDone={() => setEditing(false)} />}</AnimatePresence>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* journey */}
        <div className="border-b border-line px-5 py-4">
          <StageStepper deal={deal} bp={bp} onPick={pick} />
        </div>
        {deal.stage === "won" && data.erp && <DealOrder dealId={deal.id} />}

        {/* next step */}
        <div className="px-5 pt-4">
          <motion.div
            layout
            className={cn(
              "relative overflow-hidden rounded-2xl border p-3.5",
              next.tone === "danger" ? "border-danger/30 bg-danger-soft/60" : next.tone === "violet" ? "border-violet/25 bg-violet-soft/70" : next.tone === "neutral" ? "border-line bg-surface-2" : "border-accent/25 bg-accent-soft/70",
            )}
          >
            <div className="flex items-start gap-3">
              {next.activity ? (
                <ActivityBubble type={next.activity.type} tone={next.tone === "danger" ? "danger" : "accent"} />
              ) : (
                <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-surface/80 text-ink-2">
                  <Zap className="size-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">Next step</p>
                <p className="text-[14px] font-semibold text-ink">{next.title}</p>
                {next.detail && <p className="text-[12.5px] text-ink-2">{next.detail}</p>}
              </div>
              <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                {next.activity ? (
                  <>
                    <Button size="sm" variant="primary" onClick={() => act(completeActivity, { id: next.activity!.id })}>
                      <Check /> Done
                    </Button>
                    <Menu>
                      <MenuTrigger asChild>
                        <Button size="sm" variant="secondary">
                          <CalendarClock /> Later
                        </Button>
                      </MenuTrigger>
                      <MenuContent>
                        {snoozeOptions(now).map((o) => (
                          <MenuItem key={o.label} onSelect={() => act(rescheduleActivity, { id: next.activity!.id, dueAt: o.at })}>
                            {o.label}
                          </MenuItem>
                        ))}
                      </MenuContent>
                    </Menu>
                  </>
                ) : (
                  next.action && (
                    <Button size="sm" variant={next.action.run === "won" ? "primary" : "ink"} onClick={runNext}>
                      {next.action.label} <ChevronRight />
                    </Button>
                  )
                )}
              </div>
            </div>
          </motion.div>
        </div>

        {/* quick actions */}
        {open && (
          <div className="grid grid-cols-2 gap-2 px-5 pt-3 sm:grid-cols-4">
            {[
              { label: "Log activity", icon: <Phone />, run: () => useUi.getState().open({ type: "activity", dealId: deal.id, mode: "log" }) },
              { label: "Plan follow-up", icon: <CalendarClock />, run: () => useUi.getState().open({ type: "activity", dealId: deal.id, mode: "plan" }) },
              { label: "Add promise", icon: <Flag />, run: () => useUi.getState().open({ type: "promise", dealId: deal.id }) },
              {
                label: quotes.some((q) => q.status === "draft") ? `Open draft` : quotes.length ? `New version` : `${v.quote}`,
                icon: <FileText />,
                run: () => {
                  const draft = quotes.find((q) => q.status === "draft");
                  if (draft) openQuote(draft.id);
                  else intent({ type: "new-quote", dealId: deal.id });
                },
              },
            ].map((b) => (
              <button
                key={b.label}
                onClick={b.run}
                className="flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface text-[12.5px] font-medium text-ink-2 shadow-xs transition hover:-translate-y-px hover:border-line-2 hover:text-ink hover:shadow-card active:translate-y-0 [&_svg]:size-4 [&_svg]:text-muted"
              >
                {b.icon}
                {b.label}
              </button>
            ))}
          </div>
        )}

        <div className="px-5 pt-4">
          <Tabs
            id={`deal-${deal.id}`}
            value={tab}
            onChange={setTab}
            options={[
              { value: "thread", label: "Thread", count: facts.length },
              { value: "details", label: "Details" },
              { value: "quotes", label: v.quotes, count: quotes.length },
              { value: "promises", label: "Promises", count: promises.filter((p) => p.status === "open").length },
            ]}
          />
        </div>

        <div className="px-5 pt-4 pb-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
              {tab === "thread" && (
                <>
                  {planned.length > 0 && (
                    <div className="mb-4 space-y-1.5">
                      <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">Planned</p>
                      {planned.map((a) => (
                        <div key={a.id} className="flex items-center gap-3 rounded-xl border border-dashed border-line-2 px-3 py-2">
                          <ActivityBubble type={a.type} tone={a.dueAt! < now ? "danger" : "neutral"} className="size-7" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium">{a.subject}</p>
                            <p className={cn("text-[11.5px]", a.dueAt! < now ? "text-danger" : "text-muted")}>
                              {relDay(a.dueAt!, now)} · {userOf(data, a.ownerId)?.first}
                            </p>
                          </div>
                          <Tip label="Mark done">
                            <Button size="icon-xs" variant="secondary" onClick={() => act(completeActivity, { id: a.id })} aria-label="Mark done">
                              <Check />
                            </Button>
                          </Tip>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mb-3 flex items-center justify-between text-[12px] font-semibold tracking-wide text-muted uppercase">
                    <span>History</span>
                    <span className="font-normal tracking-normal normal-case">From the ledger · append-only</span>
                  </p>
                  <ol>
                    {facts.map((f, i) => (
                      <FactRow key={f.id} f={f} data={data} now={now} last={i === facts.length - 1} />
                    ))}
                  </ol>
                </>
              )}

              {tab === "details" && (
                <>
                  <Section
                    title="Qualification"
                    action={
                      editable && (
                        <button className="text-[12.5px] font-medium text-accent hover:underline" onClick={() => useUi.getState().open({ type: "qualify", dealId: deal.id })}>
                          Edit
                        </button>
                      )
                    }
                    className="mt-0"
                  >
                    <dl className="grid grid-cols-2 gap-2">
                      {[
                        ["Need", deal.qualification.need],
                        ["Budget", deal.qualification.budget ? inr(deal.qualification.budget) : ""],
                        ["Timeline", deal.qualification.timeline],
                        ["Decision maker", deal.qualification.decisionMaker],
                      ].map(([k, val]) => (
                        <div key={k} className={cn("rounded-xl border px-3 py-2", val ? "border-line bg-surface-2" : "border-dashed border-warn/40 bg-warn-soft/40")}>
                          <dt className="text-[11.5px] text-muted">{k}</dt>
                          <dd className={cn("mt-0.5 text-[13px]", val ? "font-medium text-ink" : "text-warn")}>{val || "Missing"}</dd>
                        </div>
                      ))}
                    </dl>
                    {missingQualification(deal.qualification).length === 0 && (
                      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-accent">
                        <Check className="size-3.5" /> Fully qualified
                      </p>
                    )}
                  </Section>
                  <Section title="Requirement">
                    <p className="rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-[13px] leading-relaxed text-ink-2">{deal.requirement || "Not captured yet."}</p>
                  </Section>
                  {contact && (
                    <Section title="Contact">
                      <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
                        <OrgMark name={contact.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold">{contact.name}</p>
                          <p className="text-[12px] text-muted">{contact.title}</p>
                        </div>
                        <Tip label={`${contact.phone} (masked in the demo)`}>
                          <Button size="icon-sm" variant="secondary" aria-label="Call" onClick={() => useUi.getState().open({ type: "activity", dealId: deal.id, mode: "log" })}>
                            <Phone />
                          </Button>
                        </Tip>
                        <Tip label={contact.email}>
                          <Button size="icon-sm" variant="secondary" aria-label="Email" onClick={() => useUi.getState().open({ type: "activity", dealId: deal.id, mode: "log" })}>
                            <Mail />
                          </Button>
                        </Tip>
                      </div>
                    </Section>
                  )}
                  <Section title="About this thread">
                    <dl className="divide-y divide-line rounded-xl border border-line text-[13px]">
                      {[
                        ["Owner", owner?.name ?? "-"],
                        ["Why this owner", deal.assignedReason],
                        ["Source", deal.source],
                        ["Location", `${account?.city}, ${account?.state}`],
                        ["Created", fmtDateLong(deal.createdAt)],
                        ["In this stage since", fmtDateLong(deal.stageEnteredAt)],
                        ["Revision", `r${deal.rev}`],
                      ].map(([k, val]) => (
                        <div key={k} className="flex gap-4 px-3 py-2">
                          <dt className="w-[130px] shrink-0 text-muted">{k}</dt>
                          <dd className="min-w-0 flex-1 text-ink">{val}</dd>
                        </div>
                      ))}
                    </dl>
                  </Section>
                </>
              )}

              {tab === "quotes" &&
                (quotes.length === 0 ? (
                  <Empty
                    icon={<FileText />}
                    title={`No ${v.quotes.toLowerCase()} yet`}
                    action={
                      open && (
                        <Button variant="primary" onClick={() => intent({ type: "new-quote", dealId: deal.id })}>
                          <Plus /> Create {v.quote.toLowerCase()}
                        </Button>
                      )
                    }
                  >
                    Lines are filled from the captured requirement, with GST worked out for the place of supply.
                  </Empty>
                ) : (
                  <ul className="space-y-2">
                    {quotes.map((q) => {
                      const t = quoteTotals(q, bp.company.state);
                      return (
                        <li key={q.id}>
                          <button onClick={() => openQuote(q.id)} className="group flex w-full items-center gap-3 rounded-xl border border-line px-3 py-3 text-left transition hover:border-line-2 hover:shadow-card">
                            <span className="grid size-9 place-items-center rounded-[10px] bg-surface-3 text-ink-2">
                              <FileText className="size-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-mono text-[12.5px] font-medium text-ink">{quoteLabel(q)}</span>
                              <span className="block text-[12px] text-muted">
                                v{q.version} · {q.lines.length} line{q.lines.length === 1 ? "" : "s"} · {t.discountPct}% off
                              </span>
                            </span>
                            <span className="text-right">
                              <span className="num block text-[13.5px] font-semibold">{inr(t.grand)}</span>
                              <QuoteBadge q={q} />
                            </span>
                            <ChevronRight className="size-4 text-faint transition group-hover:translate-x-0.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ))}

              {tab === "promises" && (
                <>
                  {promises.length === 0 ? (
                    <Empty icon={<Flag />} title="No promises yet" action={<Button onClick={() => useUi.getState().open({ type: "promise", dealId: deal.id })}><Plus /> Add promise</Button>}>
                      Track what you promised the {v.account.toLowerCase()}, and what they promised you.
                    </Empty>
                  ) : (
                    <ul className="space-y-2">
                      {promises.map((p) => (
                        <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
                          <Badge tone={p.direction === "ours" ? "info" : "violet"}>{p.direction === "ours" ? "We promised" : `${v.account} promised`}</Badge>
                          <div className="min-w-0 flex-1">
                            <p className={cn("truncate text-[13px] font-medium", p.status !== "open" && "text-muted line-through decoration-1")}>{p.text}</p>
                            <p className={cn("text-[11.5px]", p.status === "open" && p.dueAt < now ? "text-danger" : "text-muted")}>
                              {p.status === "open" ? `Due ${relDay(p.dueAt, now).toLowerCase()}` : p.status === "kept" ? "Kept" : "Broken"}
                            </p>
                          </div>
                          {p.status === "open" ? (
                            <div className="flex gap-1">
                              <Button size="xs" variant="soft" onClick={() => act(settlePromise, { id: p.id, status: "kept" })}>
                                Kept
                              </Button>
                              <Button size="xs" variant="ghost" onClick={() => act(settlePromise, { id: p.id, status: "broken" })}>
                                Broken
                              </Button>
                            </div>
                          ) : (
                            <Badge tone={p.status === "kept" ? "ok" : "danger"}>{p.status}</Badge>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function EditDeal({ dealId, rev, title, value, closeAt, onDone }: { dealId: string; rev: number; title: string; value: number; closeAt: number; onDone: () => void }) {
  const act = useAct();
  const [t, setT] = useState(title);
  const [val, setVal] = useState(String(Math.round(value / 100)));
  const [close, setClose] = useState(toLocalInput(closeAt).slice(0, 10));
  return (
    <motion.form
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
      onSubmit={(e) => {
        e.preventDefault();
        const o = act(updateDeal, { dealId, rev, patch: { title: t, value: rupees(Number(val) || 0), expectedCloseAt: fromLocalInput(`${close}T17:00`) } });
        if (o.ok) onDone();
      }}
      className="mt-3 rounded-xl border border-line bg-surface-2 p-3"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_130px_150px]">
        <Input aria-label="Title" value={t} onChange={(e) => setT(e.target.value)} />
        <Input aria-label="Value in rupees" type="number" min={0} value={val} onChange={(e) => setVal(e.target.value)} />
        <Input aria-label="Expected close date" type="date" value={close} onChange={(e) => setClose(e.target.value)} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[11.5px] text-muted">Saved with revision check: if someone else changed it first, you will be told.</p>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" type="submit">
            Save
          </Button>
        </div>
      </div>
    </motion.form>
  );
}

/** A won deal is a sales order in Operations: where it is now, one click away */
function DealOrder({ dealId }: { dealId: string }) {
  const data = useData();
  const now = useNow();
  const act = useAct();
  const { openDoc } = useNav();
  const so = orderForDeal(data.erp, dealId);
  const v = useMemo(() => (so ? orderView(data, so, now) : null), [data, so, now]);
  return (
    <div className="border-b border-line px-5 py-3.5">
      {v ? (
        <div className="flex flex-wrap items-center gap-3">
          <ShoppingBag className="size-4 text-muted" />
          <span className="text-[12.5px] font-semibold text-ink">{v.so.number}</span>
          <span className="min-w-0 flex-1">
            {v.so.status === "cancelled" ? <Badge>Cancelled</Badge> : <OrderTracker steps={v.steps} variant="compact" />}
          </span>
          {v.late && <Badge tone="warn">{v.lateDays}d late</Badge>}
          <Button size="xs" variant="secondary" onClick={() => openDoc(v.so.number)}>
            Open order
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-3 text-[12.5px] text-muted">
          <ShoppingBag className="size-4" />
          <span className="flex-1">No sales order yet for this won deal.</span>
          <Button size="xs" variant="secondary" onClick={() => act(orderFromDeal, { dealId })}>
            Open the sales order
          </Button>
        </div>
      )}
    </div>
  );
}
