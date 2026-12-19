"use client";
/** Reports: every metric names its rule. Funnel, win/loss, sources, team and stage aging. */
import { motion } from "motion/react";
import { useMemo } from "react";
import { inr, pct } from "@/domain/money";
import { METRIC_RULES, bySource, funnel, leaderboard, lostReasons, monthlyTarget, monthlyWon, stageAging } from "@/domain/selectors";
import { STALL_DAYS } from "@/domain/stages";
import type { StageId } from "@/domain/types";
import { cn } from "@/lib/cn";
import { stagger } from "@/lib/motion";
import { useBlueprint, useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { Funnel, HBars, MonthColumns } from "../charts/Charts";
import { Avatar } from "../ui/Avatar";
import { RuleTip } from "../ui/Bits";
import { Card, CardHead, PageHeader } from "../ui/Card";

const RAMP: Record<StageId, 1 | 2 | 3 | 4> = { new: 1, contacted: 1, qualified: 2, analysis: 2, proposal: 3, negotiation: 3, won: 4, lost: 1 };

export function ReportsView() {
  const data = useData();
  const bp = useBlueprint();
  const now = useNow();
  const v = bp.vocab;
  const r = useMemo(() => {
    const months = monthlyWon(data, now, 6);
    return {
      months,
      target: monthlyTarget(months),
      funnel: funnel(data, now),
      lost: lostReasons(data),
      sources: bySource(data),
      team: leaderboard(data, now),
      aging: stageAging(data),
    };
  }, [data, now]);
  const lostTotal = r.lost.reduce((s, x) => s + x.count, 0);

  return (
    <div className="space-y-4">
      <PageHeader title="Reports" sub="Every number has a written rule. Hover the (i) to read it; hover a bar for the detail." />

      <motion.div {...stagger(0)}>
        <Card>
          <CardHead title="Revenue won by month" sub="Before GST · the current month is still in progress" action={<RuleTip rule={METRIC_RULES.wonMonth} />} />
          <div className="px-5 pb-5">
            <MonthColumns points={r.months} target={r.target} label="Won value by month" height={240} />
          </div>
        </Card>
      </motion.div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <motion.div {...stagger(1)}>
          <Card className="h-full">
            <CardHead title="Conversion funnel" sub={`${v.enquiries} from the last 180 days, by the furthest stage reached`} action={<RuleTip rule={METRIC_RULES.conversion} />} />
            <div className="px-5 pb-5">
              <Funnel label="Conversion funnel" steps={r.funnel.map((s) => ({ key: s.stage, label: bp.stages[s.stage], count: s.count, pct: s.pct, ramp: RAMP[s.stage] }))} />
            </div>
          </Card>
        </motion.div>
        <motion.div {...stagger(2)}>
          <Card className="h-full">
            <CardHead title="Why we lose" sub={`${lostTotal} lost ${v.deals.toLowerCase()} · reasons are required when marking lost`} action={<RuleTip rule="Count of lost deals by the reason chosen when they were marked lost. Value is the deal value before GST." />} />
            <div className="px-5 pb-5">
              <HBars
                label="Lost deals by reason"
                items={r.lost.map((x) => ({
                  key: x.reason,
                  label: x.reason,
                  value: x.count,
                  display: `${x.count} · ${pct((x.count / Math.max(1, lostTotal)) * 100, 0)}`,
                  sub: `${inr(x.value, "compact")} of pipeline`,
                  tip: (
                    <>
                      <b className="font-semibold">{x.reason}</b>
                      <br />
                      <span className="num">
                        {x.count} lost · {inr(x.value)}
                      </span>
                    </>
                  ),
                }))}
              />
            </div>
          </Card>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <motion.div {...stagger(3)}>
          <Card className="h-full overflow-hidden">
            <CardHead title="Where business comes from" sub="All time, by source" action={<RuleTip rule="Win rate here is won ÷ all enquiries from the source, including open ones." />} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-[13px]">
                <thead>
                  <tr className="border-y border-line bg-surface-2 text-[11.5px] font-medium tracking-wide text-muted uppercase">
                    <th className="py-2 pr-3 pl-5 text-left font-medium">Source</th>
                    <th className="px-3 text-right font-medium">{v.enquiries}</th>
                    <th className="px-3 text-right font-medium">Open</th>
                    <th className="px-3 text-right font-medium">Won</th>
                    <th className="px-3 text-right font-medium">Win rate</th>
                    <th className="pr-5 pl-3 text-right font-medium">Won value</th>
                  </tr>
                </thead>
                <tbody>
                  {r.sources.map((s) => (
                    <tr key={s.source} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-3 pl-5 font-medium text-ink">{s.source}</td>
                      <td className="num px-3 text-right text-ink-2">{s.enquiries}</td>
                      <td className="num px-3 text-right text-ink-2">{s.open}</td>
                      <td className="num px-3 text-right text-ink-2">{s.won}</td>
                      <td className="px-3 text-right">
                        <span className="inline-flex items-center gap-2">
                          <span className="h-1.5 w-12 overflow-hidden rounded-full bg-surface-3">
                            <span className="block h-full rounded-full bg-[var(--viz-1)]" style={{ width: `${Math.min(100, s.rate)}%` }} />
                          </span>
                          <span className="num w-9 text-ink-2">{pct(s.rate, 0)}</span>
                        </span>
                      </td>
                      <td className="num pr-5 pl-3 text-right font-semibold text-ink">{inr(s.wonValue, "compact")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </motion.div>
        <motion.div {...stagger(4)}>
          <Card className="h-full">
            <CardHead title="Time spent in each stage" sub="Average days, for threads that moved on" action={<RuleTip rule="From stage history: the days between entering a stage and leaving it, averaged over every thread that left it. The stall limit is the blueprint's rule." />} />
            <div className="px-5 pb-5">
              <HBars
                label="Average days per stage"
                items={r.aging.map((a) => ({
                  key: a.stage,
                  label: bp.stages[a.stage],
                  value: a.days,
                  display: `${a.days.toFixed(1)} days`,
                  sub: `stall limit ${STALL_DAYS[a.stage]} days · ${a.samples} samples`,
                  ramp: RAMP[a.stage],
                  tip: (
                    <>
                      <b className="font-semibold">{bp.stages[a.stage]}</b>
                      <br />
                      <span className="num">
                        {a.days.toFixed(1)} days on average ({a.samples} threads)
                      </span>
                    </>
                  ),
                }))}
              />
            </div>
          </Card>
        </motion.div>
      </div>

      <motion.div {...stagger(5)}>
        <Card className="overflow-hidden">
          <CardHead title="Team performance" sub="Won this quarter, pipeline today, and follow-up discipline over 30 days" action={<RuleTip rule={METRIC_RULES.onTime} />} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead>
                <tr className="border-y border-line bg-surface-2 text-[11.5px] font-medium tracking-wide text-muted uppercase">
                  <th className="py-2 pr-3 pl-5 text-left font-medium">Person</th>
                  <th className="px-3 text-right font-medium">Won (quarter)</th>
                  <th className="px-3 text-right font-medium">Open pipeline</th>
                  <th className="px-3 text-right font-medium">Win rate 90d</th>
                  <th className="px-3 text-right font-medium">Activities 30d</th>
                  <th className="px-3 text-right font-medium">On time</th>
                  <th className="pr-5 pl-3 text-right font-medium">Overdue</th>
                </tr>
              </thead>
              <tbody>
                {r.team.map((t) => (
                  <tr key={t.user.id} className="border-b border-line last:border-0">
                    <td className="py-2.5 pr-3 pl-5">
                      <span className="flex items-center gap-2.5">
                        <Avatar user={t.user} size="md" />
                        <span>
                          <span className="block font-semibold text-ink">{t.user.name}</span>
                          <span className="block text-[11.5px] text-muted">{t.user.title}</span>
                        </span>
                      </span>
                    </td>
                    <td className="num px-3 text-right">
                      <b className="font-semibold text-ink">{inr(t.wonValue, "compact")}</b> <span className="text-muted">· {t.wonCount}</span>
                    </td>
                    <td className="num px-3 text-right text-ink-2">
                      {inr(t.openValue, "compact")} <span className="text-muted">· {t.openCount}</span>
                    </td>
                    <td className="num px-3 text-right text-ink-2">{t.winRate === null ? "-" : pct(t.winRate, 0)}</td>
                    <td className="num px-3 text-right text-ink-2">{t.activities30}</td>
                    <td className={cn("num px-3 text-right", t.onTimePct !== null && t.onTimePct < 70 ? "text-warn" : "text-ink-2")}>{t.onTimePct === null ? "-" : pct(t.onTimePct, 0)}</td>
                    <td className={cn("num pr-5 pl-3 text-right", t.overdue ? "font-semibold text-danger" : "text-muted")}>{t.overdue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
