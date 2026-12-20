"use client";
/** Customer 360: one account, every thread, quote and touchpoint, in one place. */
import { motion } from "motion/react";
import { ChevronRight, FileText, Mail, Phone, Plus, Star, X, CircleX } from "lucide-react";
import { useMemo } from "react";
import { ago, fmtDateLong } from "@/domain/dates";
import { inr, pct } from "@/domain/money";
import { quoteLabel, quoteTotals } from "@/domain/quote";
import { accountHealth, accountOf, accountStats, userOf } from "@/domain/selectors";
import { isOpen } from "@/domain/stages";
import { cn } from "@/lib/cn";
import { useNav } from "@/lib/hooks";
import { stagger } from "@/lib/motion";
import { useBlueprint, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Empty } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Tip } from "../ui/Menu";
import { FactRow, QuoteBadge, Section, StageChip } from "./bits";
import { accountMoney, orderViews } from "@/domain/erp/selectors";
import { DocChip, OrderTracker, StatusBadge } from "../ops/bits";

export function AccountPanel({ id }: { id: string }) {
  const data = useData();
  const bp = useBlueprint();
  const now = useNow();
  const { closeDrawer, openDeal, openQuote } = useNav();
  const v = bp.vocab;
  const account = accountOf(data, id);

  const view = useMemo(() => {
    if (!account) return null;
    const stats = accountStats(data, account.id);
    const dealIds = new Set(stats.deals.map((d) => d.id));
    return {
      stats,
      health: accountHealth(data, account.id, now),
      owner: userOf(data, account.ownerId),
      contacts: data.contacts.filter((c) => c.accountId === account.id).sort((a, b) => Number(b.primary) - Number(a.primary)),
      deals: [...stats.deals].sort((a, b) => Number(isOpen(b.stage)) - Number(isOpen(a.stage)) || b.lastActivityAt - a.lastActivityAt),
      quotes: data.quotes.filter((q) => dealIds.has(q.dealId)).sort((a, b) => b.updatedAt - a.updatedAt),
      facts: data.facts.filter((f) => (f.dealId && dealIds.has(f.dealId)) || f.entityId === account.id).sort((a, b) => b.at - a.at).slice(0, 24),
    };
  }, [data, account, now]);

  if (!account || !view) {
    return (
      <div className="grid h-full place-items-center">
        <Empty icon={<CircleX />} title={`${v.account} not found`} action={<Button onClick={closeDrawer}>Close</Button>}>
          It may have been removed when the demo was reset.
        </Empty>
      </div>
    );
  }
  const { stats, health, owner, contacts, deals, quotes, facts } = view;
  const tiles = [
    { label: "Won, lifetime", value: inr(stats.wonValue, "compact"), hint: `${deals.filter((d) => d.stage === "won").length} won` },
    { label: "Open value", value: inr(stats.openValue, "compact"), hint: `${stats.open.length} open` },
    { label: "Win rate", value: stats.winRate === null ? "-" : pct(stats.winRate, 0), hint: "Won ÷ (won + lost)" },
    { label: "Last touch", value: stats.lastActivityAt ? ago(stats.lastActivityAt, now) : "-", hint: health.label },
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="relative shrink-0 overflow-hidden border-b border-line px-5 pt-4 pb-5">
        <div aria-hidden className="aurora opacity-60" />
        <div className="relative flex items-start gap-3.5">
          <OrgMark name={account.name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-semibold tracking-wide text-muted uppercase">
              {account.kind === "person" ? bp.personTitle : v.account} · since {fmtDateLong(account.createdAt)}
            </p>
            <h2 className="display mt-0.5 text-[22px] leading-tight font-semibold text-ink">{account.name}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              <span>
                {account.segment} · {account.city}, {account.state}
              </span>
              <Badge tone={health.tone} dot>
                {health.label}
              </Badge>
              {owner && (
                <span className="inline-flex items-center gap-1.5 text-ink-2">
                  <Avatar user={owner} size="xs" /> {owner.first}
                </span>
              )}
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={closeDrawer} aria-label="Close">
            <X />
          </Button>
        </div>
        <div className="relative mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map((t, i) => (
            <motion.div key={t.label} {...stagger(i)} className="rounded-xl border border-line bg-surface/85 px-3 py-2.5 shadow-xs backdrop-blur">
              <p className="text-[11.5px] text-muted">{t.label}</p>
              <p className="num display mt-0.5 text-[18px] font-semibold text-ink">{t.value}</p>
              <p className="text-[11px] text-faint">{t.hint}</p>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8">
        {data.erp && <AccountOrders accountId={account.id} />}
        <Section
          title={`${v.deals} (${deals.length})`}
          action={
            <Button size="xs" variant="soft" onClick={() => useUi.getState().open({ type: "enquiry", accountId: account.id })}>
              <Plus /> New {v.enquiry.toLowerCase()}
            </Button>
          }
        >
          <ul className="space-y-1.5">
            {deals.map((d) => (
              <li key={d.id}>
                <button
                  onClick={() => openDeal(d.id)}
                  className="group flex w-full items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left transition hover:border-line-2 hover:shadow-card"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-ink">{d.title}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-[12px] text-muted">
                      <StageChip stage={d.stage} bp={bp} />#{d.ref} · {ago(d.lastActivityAt, now)}
                    </span>
                  </span>
                  <span className="num text-[13.5px] font-semibold">{inr(d.value, "compact")}</span>
                  <ChevronRight className="size-4 text-faint transition group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={`People (${contacts.length})`}>
          <ul className="grid gap-2 sm:grid-cols-2">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
                <OrgMark name={c.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-[13px] font-semibold">
                    {c.name}
                    {c.primary && (
                      <Tip label="Primary contact">
                        <Star className="size-3 fill-current text-warn" aria-label="Primary contact" />
                      </Tip>
                    )}
                  </p>
                  <p className="truncate text-[12px] text-muted">{c.title}</p>
                </div>
                <Tip label={`${c.phone} (masked in the demo)`}>
                  <span className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-3">
                    <Phone className="size-3.5" />
                  </span>
                </Tip>
                <Tip label={c.email}>
                  <span className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-3">
                    <Mail className="size-3.5" />
                  </span>
                </Tip>
              </li>
            ))}
          </ul>
        </Section>

        {quotes.length > 0 && (
          <Section title={`${v.quotes} (${quotes.length})`}>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {quotes.slice(0, 6).map((q) => (
                <li key={q.id}>
                  <button onClick={() => openQuote(q.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-surface-2">
                    <FileText className="size-4 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink">{quoteLabel(q)}</span>
                    <QuoteBadge q={q} />
                    <span className="num w-24 text-right text-[13px] font-semibold">{inr(quoteTotals(q, bp.company.state).grand, "compact")}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Timeline">
          {facts.length ? (
            <ol className={cn("pt-1")}>
              {facts.map((f, i) => (
                <FactRow key={f.id} f={f} data={data} now={now} last={i === facts.length - 1} />
              ))}
            </ol>
          ) : (
            <p className="text-[13px] text-muted">Nothing recorded yet.</p>
          )}
        </Section>
      </div>
    </div>
  );
}

/** Orders and money with this customer, from operations */
function AccountOrders({ accountId }: { accountId: string }) {
  const data = useData();
  const now = useNow();
  const money = useMemo(() => accountMoney(data, accountId, now), [data, accountId, now]);
  const orders = useMemo(() => orderViews(data, now).filter((v) => v.so.accountId === accountId), [data, accountId, now]);
  if (!money || !orders.length) return null;
  return (
    <Section title={`Orders and money (${orders.length})`}>
      <div className="mb-2 grid grid-cols-3 gap-2">
        {[
          ["Open orders", String(money.openOrders), ""],
          ["Outstanding", inr(money.outstanding, "compact"), ""],
          ["Overdue", inr(money.overdue, "compact"), money.overdue ? "text-danger" : ""],
        ].map(([k, v, tone]) => (
          <div key={k} className="rounded-xl border border-line bg-surface-2 px-3 py-2">
            <p className="text-[11px] text-muted">{k}</p>
            <p className={cn("num text-[14px] font-semibold text-ink", tone)}>{v}</p>
          </div>
        ))}
      </div>
      <ul className="space-y-1.5">
        {orders.slice(0, 6).map((v) => (
          <li key={v.so.id} className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2">
            <DocChip number={v.so.number} />
            <span className="min-w-0 flex-1">{v.so.status === "cancelled" ? <span className="text-[12px] text-muted">Cancelled</span> : <OrderTracker steps={v.steps} variant="compact" />}</span>
            <StatusBadge s={v.status} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
