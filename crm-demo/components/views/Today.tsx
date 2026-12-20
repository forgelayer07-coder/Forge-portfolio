"use client";
/** Today: the home screen for a salesperson. What is due, what was promised, what needs a decision. */
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, Check, ChevronRight, CircleCheckBig, Factory, Flag, PartyPopper, ShieldCheck, TriangleExclamationPoint } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { completeActivity, rescheduleActivity, settlePromise, snoozeOptions } from "@/domain/commands";
import { fmtDateLong, fmtTime, relDay } from "@/domain/dates";
import { inr } from "@/domain/money";
import { quoteLabel, quoteTotals } from "@/domain/quote";
import { accountOf, stalledDeals, todayFor, userOf, type TodayItem } from "@/domain/selectors";
import { opsTasksFor, type OpsTask } from "@/domain/erp/selectors";
import { isOpsRole } from "@/domain/policy";
import type { Commitment, Id } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct, useNav } from "@/lib/hooks";
import { stagger } from "@/lib/motion";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { ActivityBubble } from "../features/bits";
import { TaskRow as OpsTaskRow } from "../ops/bits";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, CardHead, PageHeader } from "../ui/Card";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "../ui/Menu";

export function TodayView() {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const t = useMemo(() => todayFor(data, actor, now), [data, actor, now]);
  const stalls = useMemo(() => stalledDeals(data, now, (d) => d.ownerId === actor.id).slice(0, 4), [data, now, actor.id]);
  const ops = useMemo(() => (data.erp ? opsTasksFor(data, actor, now) : []), [data, actor, now]);
  const opsFirst = isOpsRole(actor.role);
  const left = t.overdue.length + t.today.length + ops.length;
  const total = left + t.doneToday;
  const progress = total ? t.doneToday / total : 1;

  return (
    <div>
      <PageHeader
        eyebrow={fmtDateLong(now)}
        title={left ? `${left} thing${left === 1 ? "" : "s"} to do today` : "All clear for today"}
        sub={`${t.doneToday} done so far${t.overdue.length ? ` · ${t.overdue.length} overdue, oldest first` : ""} · ${actor.name}, ${actor.title}`}
        actions={<ProgressRing value={progress} label={`${t.doneToday} of ${total}`} />}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          {left === 0 && (
            <Card className="relative overflow-hidden">
              <div aria-hidden className="aurora opacity-80" />
              <div className="relative flex items-center gap-4 px-6 py-7">
                <span className="grid size-12 place-items-center rounded-2xl bg-brand text-on-brand shadow-brand">
                  <PartyPopper className="size-6" />
                </span>
                <div>
                  <p className="display text-[19px] font-semibold text-ink">You&apos;re all caught up</p>
                  <p className="text-[13px] text-muted">Nothing overdue and nothing left for today. Plan ahead, or pick up a quiet {bp.vocab.deal.toLowerCase()} on the right.</p>
                </div>
              </div>
            </Card>
          )}
          {opsFirst && <OpsGroup tasks={ops} />}
          {(!opsFirst || t.overdue.length + t.today.length + t.upcoming.length > 0) && (
            <>
              <TaskGroup title="Overdue" tone="danger" items={t.overdue} now={now} empty={null} />
              <TaskGroup title="Today" tone="accent" items={t.today} now={now} empty={t.overdue.length || ops.length ? null : undefined} />
              <TaskGroup title="Next 7 days" tone="neutral" items={t.upcoming} now={now} empty={<p className="px-5 pb-5 text-[13px] text-muted">Nothing planned yet for the coming week.</p>} muted />
            </>
          )}
          {!opsFirst && <OpsGroup tasks={ops} />}
        </div>

        <div className="space-y-5">
          {!opsFirst && <PromisesCard ours={t.promisesOurs} theirs={t.promisesTheirs} now={now} />}
          {(t.approvals.length > 0 || t.myRequests.length > 0) && (
            <motion.div {...stagger(3)}>
              <Card>
                <CardHead icon={<ShieldCheck />} title="Approvals" sub={t.approvals.length ? `${t.approvals.length} waiting for your decision` : "Your requests"} />
                <ul className="px-3 pb-3">
                  {t.approvals.map((q) => (
                    <ApprovalRow key={q.id} quoteId={q.id} mine={false} />
                  ))}
                  {t.myRequests.map((q) => (
                    <ApprovalRow key={q.id} quoteId={q.id} mine />
                  ))}
                </ul>
              </Card>
            </motion.div>
          )}
          {stalls.length > 0 && (
            <motion.div {...stagger(4)}>
              <Card>
                <CardHead icon={<TriangleExclamationPoint />} title="Going quiet" sub={`Your ${bp.vocab.deals.toLowerCase()} with no recent activity`} />
                <ul className="px-3 pb-3">
                  {stalls.map((s) => (
                    <StallRow key={s.deal.id} dealId={s.deal.id} title={s.deal.title} reason={s.reasons[0]} value={s.deal.value} />
                  ))}
                </ul>
              </Card>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Operations work for this person: receive, start, inspect, dispatch, collect… each with its button */
function OpsGroup({ tasks }: { tasks: OpsTask[] }) {
  if (!tasks.length) return null;
  return (
    <motion.div {...stagger(1)}>
      <Card>
        <CardHead
          icon={<Factory />}
          title={
            <span className="flex items-center gap-2">
              Operations
              <span className="num rounded-full bg-surface-3 px-1.5 text-[11.5px] font-medium text-muted">{tasks.length}</span>
            </span>
          }
          sub="Orders, stock, the shop floor, dispatch and money, for your role"
        />
        <ul className="px-3 pb-3">
          <AnimatePresence initial={false}>
            {tasks.map((x) => (
              <OpsTaskRow key={x.id} t={x} />
            ))}
          </AnimatePresence>
        </ul>
      </Card>
    </motion.div>
  );
}

function ProgressRing({ value, label }: { value: number; label: string }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-2 shadow-xs">
      <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden className="-rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="5" />
        <motion.circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke="var(--viz-1)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - value) }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div>
        <p className="num text-[15px] font-semibold text-ink">{label}</p>
        <p className="text-[11.5px] text-muted">done today</p>
      </div>
    </div>
  );
}

function TaskGroup({ title, tone, items, now, empty, muted }: { title: string; tone: "danger" | "accent" | "neutral"; items: TodayItem[]; now: number; empty?: ReactNode; muted?: boolean }) {
  if (!items.length && empty === null) return null;
  return (
    <motion.div {...stagger(tone === "danger" ? 1 : tone === "accent" ? 2 : 3)}>
      <Card className={cn(tone === "danger" && items.length > 0 && "border-danger/25")}>
        <CardHead
          title={
            <span className="flex items-center gap-2">
              <span className={cn("size-2 rounded-full", tone === "danger" ? "bg-danger" : tone === "accent" ? "bg-[var(--viz-1)]" : "bg-faint")} aria-hidden />
              {title}
              <span className="num rounded-full bg-surface-3 px-1.5 text-[11.5px] font-medium text-muted">{items.length}</span>
            </span>
          }
        />
        {items.length === 0 ? (
          (empty ?? <p className="px-5 pb-5 text-[13px] text-muted">Nothing due today.</p>)
        ) : (
          <ul className="px-3 pb-3">
            <AnimatePresence initial={false}>
              {items.map((it) => (
                <TaskRow key={it.id} item={it} now={now} muted={muted} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>
    </motion.div>
  );
}

function TaskRow({ item, now, muted }: { item: TodayItem; now: number; muted?: boolean }) {
  const data = useData();
  const act = useAct();
  const { openDeal } = useNav();
  const [checking, setChecking] = useState(false);
  const a = item.activity!;
  const deal = item.deal;
  const account = deal ? accountOf(data, deal.accountId) : undefined;
  const done = () => {
    if (checking) return;
    setChecking(true);
    // let the check animation play, then record it
    window.setTimeout(() => act(completeActivity, { id: a.id }), 420);
  };
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 40, height: 0, marginTop: 0, marginBottom: 0, transition: { duration: 0.28 } }}
      className="group relative flex items-center gap-3 overflow-hidden rounded-xl px-2 py-2.5 hover:bg-surface-2"
    >
      <button
        onClick={done}
        aria-label={`Mark done: ${a.subject}`}
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] transition-colors",
          checking ? "border-[var(--viz-1)] bg-[var(--viz-1)] text-white" : "border-line-2 text-transparent hover:border-[var(--viz-1)] hover:text-[var(--viz-1)]",
        )}
      >
        <motion.span initial={false} animate={checking ? { scale: [0.4, 1.25, 1] } : { scale: 1 }} transition={{ duration: 0.35 }}>
          <Check className="size-3.5" strokeWidth={3} />
        </motion.span>
      </button>
      <ActivityBubble type={a.type} tone={item.overdue ? "danger" : muted ? "neutral" : "accent"} className="size-8" />
      <button onClick={() => deal && openDeal(deal.id)} className="min-w-0 flex-1 text-left">
        <span className={cn("block truncate text-[13.5px] font-medium transition-colors", checking ? "text-muted line-through" : "text-ink")}>{a.subject}</span>
        <span className="block truncate text-[12px] text-muted">
          {deal?.title}
          {account && <> · {account.name}</>}
        </span>
      </button>
      <span className={cn("hidden shrink-0 text-right text-[12px] sm:block", item.overdue ? "text-danger" : !muted && item.at < now ? "text-warn" : "text-muted")}>
        {item.overdue ? relDay(item.at, now) : muted ? `${relDay(item.at, now)}, ${fmtTime(item.at)}` : `${fmtTime(item.at)}${item.at < now ? " · late" : ""}`}
      </span>
      <Menu>
        <MenuTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label="Reschedule" className="opacity-60 group-hover:opacity-100">
            <CalendarClock />
          </Button>
        </MenuTrigger>
        <MenuContent>
          {snoozeOptions(now).map((o) => (
            <MenuItem key={o.label} onSelect={() => act(rescheduleActivity, { id: a.id, dueAt: o.at })}>
              {o.label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
      {deal && <ChevronRight className="hidden size-4 shrink-0 text-faint sm:block" />}
    </motion.li>
  );
}

function PromisesCard({ ours, theirs, now }: { ours: Commitment[]; theirs: Commitment[]; now: number }) {
  const bp = useBlueprint();
  const [side, setSide] = useState<"ours" | "theirs">("ours");
  const list = side === "ours" ? ours : theirs;
  return (
    <motion.div {...stagger(2)}>
      <Card>
        <CardHead icon={<Flag />} title="Promises this week" sub="Kept promises build trust. Broken ones are recorded." />
        <div className="px-5">
          <Segmented
            id="today-promises"
            value={side}
            onChange={setSide}
            options={[
              { value: "ours", label: "We promised", count: ours.length },
              { value: "theirs", label: `${bp.vocab.account} promised`, count: theirs.length },
            ]}
          />
        </div>
        <ul className="px-3 pt-2 pb-3">
          <AnimatePresence initial={false} mode="popLayout">
            {list.length === 0 && (
              <motion.li key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 px-2 py-4 text-[13px] text-muted">
                <CircleCheckBig className="size-4 text-accent" /> Nothing due this week.
              </motion.li>
            )}
            {list.map((p) => (
              <PromiseRow key={p.id} p={p} now={now} />
            ))}
          </AnimatePresence>
        </ul>
      </Card>
    </motion.div>
  );
}

function PromiseRow({ p, now }: { p: Commitment; now: number }) {
  const data = useData();
  const act = useAct();
  const { openDeal } = useNav();
  const overdue = p.dueAt < now;
  return (
    <motion.li layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} className="rounded-xl px-2 py-2 hover:bg-surface-2">
      <button onClick={() => openDeal(p.dealId)} className="block w-full text-left">
        <span className="block text-[13px] font-medium text-ink">{p.text}</span>
        <span className="block truncate text-[12px] text-muted">
          {accountOf(data, p.accountId)?.name} · <span className={cn(overdue && "text-danger")}>{overdue ? `was due ${relDay(p.dueAt, now).toLowerCase()}` : `due ${relDay(p.dueAt, now).toLowerCase()}`}</span>
        </span>
      </button>
      <div className="mt-1.5 flex gap-1.5">
        <Button size="xs" variant="soft" onClick={() => act(settlePromise, { id: p.id, status: "kept" })}>
          <Check /> Kept
        </Button>
        <Button size="xs" variant="ghost" onClick={() => act(settlePromise, { id: p.id, status: "broken" })}>
          Broken
        </Button>
      </div>
    </motion.li>
  );
}

function ApprovalRow({ quoteId, mine }: { quoteId: Id; mine: boolean }) {
  const data = useData();
  const bp = useBlueprint();
  const { openQuote } = useNav();
  const q = data.quotes.find((x) => x.id === quoteId);
  if (!q?.approval) return null;
  const who = userOf(data, q.approval.requestedBy);
  return (
    <li>
      <button onClick={() => openQuote(q.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2">
        {who && <Avatar user={who} size="md" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{accountOf(data, q.accountId)?.name}</span>
          <span className="block truncate text-[12px] text-muted">
            {quoteLabel(q)} · {inr(quoteTotals(q, bp.company.state).grand, "compact")}
          </span>
        </span>
        <Badge tone="violet">{q.approval.discountPct}% off</Badge>
        {mine && <Badge tone="neutral">Waiting</Badge>}
      </button>
    </li>
  );
}

function StallRow({ dealId, title, reason, value }: { dealId: Id; title: string; reason: string; value: number }) {
  const { openDeal } = useNav();
  return (
    <li>
      <button onClick={() => openDeal(dealId)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2">
        <span className="size-2 shrink-0 rounded-full bg-warn" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{title}</span>
          <span className="block truncate text-[12px] text-muted">{reason}</span>
        </span>
        <span className="num text-[12.5px] font-semibold">{inr(value, "compact")}</span>
      </button>
    </li>
  );
}
