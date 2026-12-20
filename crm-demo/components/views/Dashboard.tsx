"use client";
import { isOpsRole } from "@/domain/policy";
import { OpsOverview } from "./erp/Overview";
import { motion } from "motion/react";
import { ArrowRight, Clock, Gauge, Plus, ShieldCheck, Sun, Target, TrendingDown, TrendingUp, TriangleExclamationPoint, Trophy } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { fmtDateLong, greeting } from "@/domain/dates";
import { inr, pct } from "@/domain/money";
import {
  METRIC_RULES, approvalsFor, kpis, leaderboard, monthlyTarget, monthlyWon, pipelineByStage, sellers, stalledDeals, todayFor, userOf, weeklyNew, weeklyWon, type Scope,
} from "@/domain/selectors";
import { OPEN_STAGES } from "@/domain/stages";
import type { StageId } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useNav } from "@/lib/hooks";
import { stagger } from "@/lib/motion";
import { useActor, useBlueprint, useCrm, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { HBars, MonthColumns, Sparkline } from "../charts/Charts";
import { FactRow } from "../features/bits";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Meter, NumberRoll, RuleTip, Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, CardHead } from "../ui/Card";

const RAMP: Record<StageId, 1 | 2 | 3 | 4> = { new: 1, contacted: 1, qualified: 2, analysis: 2, proposal: 3, negotiation: 4, won: 4, lost: 1 };

export function DashboardView() {
  const actor = useActor();
  const hasErp = useCrm((s) => !!s.data?.erp);
  if (!hasErp) return <Dashboard key={actor.id} />;
  return <DashboardSwitch key={actor.id} />;
}

/** Sales and Operations share the home page (UI plan v2 §11); the operations team lands on Operations */
function DashboardSwitch() {
  const actor = useActor();
  const [tab, setTab] = useState<"sales" | "ops">(isOpsRole(actor.role) ? "ops" : "sales");
  return (
    <div>
      <div className="mb-4 flex items-center justify-end gap-3">
        <span className="hidden text-[12px] text-muted sm:inline">One record from enquiry to cash</span>
        <Segmented
          id="home-tab"
          value={tab}
          onChange={setTab}
          options={[
            { value: "sales", label: "Sales" },
            { value: "ops", label: "Operations" },
          ]}
        />
      </div>
      {tab === "sales" ? <Dashboard /> : <OpsOverview />}
    </div>
  );
}

function Dashboard() {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const { openDeal } = useNav();
  const [scope, setScope] = useState<Scope>(actor.role === "exec" ? "mine" : "team");
  const v = bp.vocab;
  const ownerId = scope === "mine" ? actor.id : undefined;

  const m = useMemo(() => {
    const filter = ownerId ? (d: { ownerId: string }) => d.ownerId === ownerId : undefined;
    const months = monthlyWon(data, now, 6, ownerId);
    const teamMonths = ownerId ? monthlyWon(data, now, 6) : months;
    return {
      k: kpis(data, now, ownerId),
      months,
      // the target is set for the team; a person sees an equal share of it
      target: ownerId ? Math.round(monthlyTarget(teamMonths) / Math.max(1, sellers(data).length)) : monthlyTarget(months),
      newWeeks: weeklyNew(data, now),
      wonWeeks: weeklyWon(data, now),
      stages: pipelineByStage(data, OPEN_STAGES, filter),
      stalls: stalledDeals(data, now, filter).slice(0, 5),
      board: leaderboard(data, now),
      today: todayFor(data, actor, now),
      approvals: approvalsFor(data, actor),
      facts: [...data.facts].filter((f) => f.dealId && (!ownerId || data.deals.find((d) => d.id === f.dealId)?.ownerId === ownerId)).sort((a, b) => b.at - a.at).slice(0, 7),
    };
  }, [data, now, ownerId, actor]);

  const { k } = m;
  const delta = k.wonPrevSamePeriod ? ((k.wonMonth - k.wonPrevSamePeriod) / k.wonPrevSamePeriod) * 100 : null;
  const dueToday = m.today.today.length + m.today.overdue.length;
  const weekLabels = m.newWeeks.map((_, i) => (i === m.newWeeks.length - 1 ? "This week" : `${m.newWeeks.length - 1 - i} wk ago`));

  return (
    <div className="space-y-5">
      {/* hero */}
      <motion.section {...stagger(0)} className="relative overflow-hidden rounded-[22px] border border-line bg-surface px-5 py-5 shadow-card sm:px-7 sm:py-6">
        <div aria-hidden className="aurora" />
        <div aria-hidden className="gridlines opacity-60 [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-muted">
              {fmtDateLong(now)} · {bp.company.short}
            </p>
            <h1 className="display mt-1 text-[28px] leading-tight font-semibold text-ink sm:text-[32px]">
              {greeting(now)}, {actor.first}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13.5px] text-ink-2">
              <Link href="/today/" className="inline-flex items-center gap-1.5 hover:text-ink">
                <Sun className="size-4 text-warn" />
                <b className="font-semibold text-ink">{dueToday}</b> follow-up{dueToday === 1 ? "" : "s"} today
                {m.today.overdue.length > 0 && <span className="text-danger">({m.today.overdue.length} overdue)</span>}
              </Link>
              {m.approvals.length > 0 && (
                <Link href="/approvals/" className="inline-flex items-center gap-1.5 hover:text-ink">
                  <ShieldCheck className="size-4 text-violet" />
                  <b className="font-semibold text-ink">{m.approvals.length}</b> approval{m.approvals.length === 1 ? "" : "s"} waiting for you
                </Link>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Target className="size-4 text-accent" />
                <b className="num font-semibold text-ink">{inr(k.openValue, "compact")}</b> open in {k.openCount} {v.deals.toLowerCase()}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              id="dash-scope"
              value={scope}
              onChange={setScope}
              options={[
                { value: "mine", label: "Mine" },
                { value: "team", label: "Team" },
              ]}
            />
            <Button variant="primary" onClick={() => useUi.getState().open({ type: "enquiry" })}>
              <Plus /> New {v.enquiry.toLowerCase()}
            </Button>
          </div>
        </div>
      </motion.section>

      {/* KPI tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi i={1} icon={<Target />} label="Open pipeline" rule={METRIC_RULES.openPipeline} value={<NumberRoll value={k.openValue} kind="inr" />} sub={`${k.openCount} open · weighted ${inr(k.weightedValue, "compact")}`}>
          <Sparkline values={m.newWeeks} labels={weekLabels} label={`New ${v.enquiries.toLowerCase()} per week`} format={(n) => `${n} new`} />
          <p className="mt-1 text-[11px] text-faint">New {v.enquiries.toLowerCase()} per week</p>
        </Kpi>
        <Kpi
          i={2}
          icon={<Trophy />}
          label="Won this month"
          rule={METRIC_RULES.wonMonth}
          value={<NumberRoll value={k.wonMonth} kind="inr" />}
          sub={
            <span className="inline-flex items-center gap-1.5">
              {k.wonMonthCount} won
              {delta !== null && (
                <Badge tone={delta >= 0 ? "ok" : "danger"} icon={delta >= 0 ? <TrendingUp /> : <TrendingDown />}>
                  {delta >= 0 ? "+" : ""}
                  {pct(delta, 0)} vs last month
                </Badge>
              )}
            </span>
          }
        >
          <Sparkline values={m.wonWeeks} labels={weekLabels} label="Won value per week" format={(n) => inr(n, "compact")} />
          <p className="mt-1 text-[11px] text-faint">Won value per week (team)</p>
        </Kpi>
        <Kpi i={3} icon={<Gauge />} label="Win rate, 90 days" rule={METRIC_RULES.winRate} value={<NumberRoll value={k.winRate} kind="pct" />} sub={`Previous 90 days: ${pct(k.winRatePrev, 0)}`}>
          <Meter value={k.winRate} className="mt-4 h-2" label="Win rate" />
          <div className="mt-1.5 flex justify-between text-[11px] text-faint">
            <span>0%</span>
            <span>100%</span>
          </div>
        </Kpi>
        <Kpi i={4} icon={<Clock />} label="Average cycle" rule={METRIC_RULES.cycle} value={<><NumberRoll value={k.cycleDays} /> <span className="text-[16px] font-medium text-muted">days</span></>} sub={`Average won ${v.deal.toLowerCase()} ${inr(k.avgWon, "compact")}`}>
          <div className="mt-3 flex items-center gap-1" aria-hidden>
            {Array.from({ length: 12 }, (_, i) => (
              <motion.span
                key={i}
                className="h-6 flex-1 origin-bottom rounded-[3px]"
                style={{ background: i < Math.min(12, Math.round(k.cycleDays / 7)) ? "var(--viz-1)" : "var(--surface-3)" }}
                initial={{ scaleY: 0.2, opacity: 0 }}
                animate={{ scaleY: 1, opacity: 1 }}
                transition={{ delay: 0.3 + i * 0.03 }}
              />
            ))}
          </div>
          <p className="mt-1 text-[11px] text-faint">Each block is one week</p>
        </Kpi>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <motion.div {...stagger(5)} className="lg:col-span-2">
          <Card className="h-full">
            <CardHead
              title="Revenue won"
              sub={`Last 6 months${ownerId ? `, ${actor.first}` : ", team"} · target is the recent average + 15%`}
              action={<RuleTip rule="Value of deals marked won in each calendar month, before GST. The current month is still in progress (striped)." />}
            />
            <div className="px-5 pt-3 pb-5">
              <MonthColumns points={m.months} target={m.target} label="Won value by month" />
            </div>
          </Card>
        </motion.div>

        <motion.div {...stagger(6)}>
          <Card className="flex h-full flex-col">
            <CardHead
              icon={<TriangleExclamationPoint />}
              title="Needs attention"
              sub="Gone quiet or past the close date"
              action={<RuleTip rule={METRIC_RULES.stalled} />}
            />
            <ul className="flex-1 space-y-1 px-3 pb-3">
              {m.stalls.length === 0 && <li className="px-2 py-6 text-center text-[13px] text-muted">Nothing at risk. Every open {v.deal.toLowerCase()} is moving.</li>}
              {m.stalls.map((s) => {
                const owner = userOf(data, s.deal.ownerId);
                return (
                  <li key={s.deal.id}>
                    <button onClick={() => openDeal(s.deal.id)} className="group flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-surface-2">
                      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", s.severity > 3 ? "bg-danger" : "bg-warn")} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-ink group-hover:underline">{s.deal.title}</span>
                        <span className="block truncate text-[12px] text-muted">{s.reasons.join(" · ")}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="num text-[12.5px] font-semibold">{inr(s.deal.value, "compact")}</span>
                        {owner && <Avatar user={owner} size="xs" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Link href="/pipeline/" className="flex items-center justify-center gap-1.5 border-t border-line py-2.5 text-[12.5px] font-medium text-accent hover:bg-surface-2">
              Open the pipeline <ArrowRight className="size-3.5" />
            </Link>
          </Card>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <motion.div {...stagger(7)}>
          <Card className="h-full">
            <CardHead title="Pipeline by stage" sub="Open value before GST" action={<RuleTip rule={METRIC_RULES.weighted} />} />
            <div className="px-5 pb-5">
              <HBars
                label="Open pipeline value by stage"
                items={m.stages.map((s) => ({
                  key: s.stage,
                  label: bp.stages[s.stage],
                  value: s.value,
                  display: inr(s.value, "compact"),
                  sub: `${s.count} ${s.count === 1 ? v.deal.toLowerCase() : v.deals.toLowerCase()} · weighted ${inr(s.weighted, "compact")}`,
                  ramp: RAMP[s.stage],
                  tip: (
                    <>
                      <b className="font-semibold">{bp.stages[s.stage]}</b> · {s.count} open
                      <br />
                      <span className="num">Value {inr(s.value)}</span>
                    </>
                  ),
                }))}
              />
            </div>
          </Card>
        </motion.div>

        <motion.div {...stagger(8)}>
          <Card className="h-full">
            <CardHead title="Team this quarter" sub="Won value, open pipeline and follow-up discipline" />
            <ul className="px-3 pb-3">
              {m.board.slice(0, 5).map((r, i) => (
                <li key={r.user.id} className={cn("flex items-center gap-3 rounded-xl px-2 py-2", r.user.id === actor.id && "bg-accent-soft/60")}>
                  <span className={cn("num w-4 text-center text-[12px] font-semibold", i === 0 ? "text-accent" : "text-faint")}>{i + 1}</span>
                  <Avatar user={r.user} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">
                      {r.user.name}
                      {r.user.id === actor.id && <span className="font-normal text-muted"> (you)</span>}
                    </span>
                    <span className="block truncate text-[11.5px] text-muted">
                      {r.openCount} open · {r.onTimePct === null ? "no follow-ups due" : `${Math.round(r.onTimePct)}% on time`}
                      {r.overdue > 0 && <span className="text-danger"> · {r.overdue} overdue</span>}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="num block text-[13px] font-semibold">{inr(r.wonValue, "compact")}</span>
                    <span className="block text-[11px] text-muted">{r.wonCount} won</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </motion.div>

        <motion.div {...stagger(9)}>
          <Card className="flex h-full flex-col">
            <CardHead title="Latest in the ledger" sub="Every change, by people and automations" />
            <ol className="flex-1 px-5">
              {m.facts.map((f, i) => (
                <FactRow key={f.id} f={f} data={data} now={now} last={i === m.facts.length - 1} />
              ))}
            </ol>
            <Link href="/audit/" className="mt-2 flex items-center justify-center gap-1.5 border-t border-line py-2.5 text-[12.5px] font-medium text-accent hover:bg-surface-2">
              Full audit log <ArrowRight className="size-3.5" />
            </Link>
          </Card>
        </motion.div>
      </div>

      {/* top open deals */}
      <TopDeals ownerId={ownerId} />
    </div>
  );
}

function Kpi({ i, icon, label, rule, value, sub, children }: { i: number; icon: ReactNode; label: string; rule: string; value: ReactNode; sub: ReactNode; children?: ReactNode }) {
  return (
    <motion.div {...stagger(i)}>
      <Card className="group relative h-full overflow-hidden px-5 pt-4 pb-4 transition-shadow hover:shadow-lift">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 text-[12.5px] font-medium text-muted [&_svg]:size-4">
            <span className="grid size-7 place-items-center rounded-lg bg-surface-3 text-ink-2 transition group-hover:bg-accent-soft group-hover:text-accent">{icon}</span>
            {label}
          </p>
          <RuleTip rule={rule} />
        </div>
        <p className="display mt-3 text-[27px] leading-none font-semibold text-ink">{value}</p>
        <div className="mt-2 text-[12px] text-muted">{sub}</div>
        <div className="mt-3">{children}</div>
      </Card>
    </motion.div>
  );
}

function TopDeals({ ownerId }: { ownerId?: string }) {
  const data = useData();
  const bp = useBlueprint();
  const now = useNow();
  const { openDeal } = useNav();
  const deals = data.deals
    .filter((d) => (d.stage === "proposal" || d.stage === "negotiation") && (!ownerId || d.ownerId === ownerId))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  if (!deals.length) return null;
  return (
    <motion.div {...stagger(10)}>
      <Card>
        <CardHead title={`Biggest ${bp.vocab.deals.toLowerCase()} close to the finish`} sub={`${bp.stages.proposal} and ${bp.stages.negotiation}`} action={<Link href="/pipeline/" className="text-[12.5px] font-medium text-accent hover:underline">View board</Link>} />
        <div className="scroll-fade-x overflow-x-auto px-5 pb-5">
          <div className="flex gap-3">
            {deals.map((d, i) => {
              const acc = data.accounts.find((a) => a.id === d.accountId);
              const owner = userOf(data, d.ownerId);
              const days = Math.round((d.expectedCloseAt - now) / 86_400_000);
              return (
                <motion.button
                  key={d.id}
                  {...stagger(i)}
                  whileHover={{ y: -3 }}
                  onClick={() => openDeal(d.id)}
                  className="w-[236px] shrink-0 rounded-2xl border border-line bg-surface-2 p-3.5 text-left transition-shadow hover:shadow-lift"
                >
                  <span className="flex items-center gap-2">
                    <OrgMark name={acc?.name ?? "?"} size="sm" />
                    <span className="min-w-0 truncate text-[12px] text-muted">{acc?.name}</span>
                  </span>
                  <span className="mt-2 line-clamp-2 block h-[38px] text-[13.5px] leading-snug font-semibold text-ink">{d.title}</span>
                  <span className="mt-2 flex items-end justify-between">
                    <span className="num display text-[19px] font-semibold text-ink">{inr(d.value, "compact")}</span>
                    {owner && <Avatar user={owner} size="sm" />}
                  </span>
                  <span className="mt-2 flex items-center justify-between text-[11.5px]">
                    <Badge tone={d.stage === "negotiation" ? "accent" : "info"}>{bp.stages[d.stage]}</Badge>
                    <span className={cn(days < 0 ? "text-danger" : "text-muted")}>{days < 0 ? `${-days}d overdue` : `closes in ${days}d`}</span>
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
