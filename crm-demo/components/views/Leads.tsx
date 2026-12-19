"use client";
/** Enquiries: new and contacted threads, waiting for first contact or qualification. */
import { AnimatePresence, motion } from "motion/react";
import { Info, Inbox, Phone, Plus, Search, Sparkles, WandSparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { age, ago, daysBetween } from "@/domain/dates";
import { inr } from "@/domain/money";
import { userOf, type Scope } from "@/domain/selectors";
import { LEAD_STAGES, STALL_DAYS } from "@/domain/stages";
import type { Deal } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useNav } from "@/lib/hooks";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { StageChip, suggestNext } from "../features/bits";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Empty, Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, PageHeader } from "../ui/Card";
import { Input, Select } from "../ui/Field";
import { Tip } from "../ui/Menu";

type StageFilter = "all" | "new" | "contacted";

export function LeadsView() {
  const actor = useActor();
  return <Leads key={actor.id} />;
}

function Leads() {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const { openDeal } = useNav();
  const v = bp.vocab;
  const [scope, setScope] = useState<Scope>(actor.role === "exec" ? "mine" : "team");
  const [stage, setStage] = useState<StageFilter>("all");
  const [source, setSource] = useState("all");
  const [q, setQ] = useState("");

  const all = useMemo(() => data.deals.filter((d) => LEAD_STAGES.includes(d.stage)), [data.deals]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((d) => scope === "team" || d.ownerId === actor.id)
      .filter((d) => stage === "all" || d.stage === stage)
      .filter((d) => source === "all" || d.source === source)
      .filter((d) => {
        if (!needle) return true;
        const a = data.accounts.find((x) => x.id === d.accountId);
        return `${d.title} ${a?.name ?? ""} ${d.ref} ${d.requirement}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => (a.stage === b.stage ? a.createdAt - b.createdAt : a.stage === "new" ? -1 : 1));
  }, [all, scope, stage, source, q, actor.id, data.accounts]);

  const nNew = all.filter((d) => d.stage === "new").length;
  const late = all.filter((d) => d.stage === "new" && daysBetween(d.createdAt, now) >= STALL_DAYS.new).length;
  const sources = [...new Set(all.map((d) => d.source))];

  return (
    <div>
      <PageHeader
        title={v.enquiries}
        sub={`${all.length} waiting to be qualified · ${nNew} not contacted yet${late ? ` · ${late} past the 1-day response rule` : ""}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => useUi.getState().open({ type: "enquiry" })}>
              <WandSparkles /> Paste a message
            </Button>
            <Button variant="primary" onClick={() => useUi.getState().open({ type: "enquiry" })}>
              <Plus /> New {v.enquiry.toLowerCase()}
            </Button>
          </>
        }
      />

      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-violet/20 bg-violet-soft/50 px-3.5 py-2.5 text-[12.5px] text-ink-2">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-violet" />
        <p>
          <b className="font-semibold text-ink">Rules do the moving.</b> Logging the first call or visit moves an {v.enquiry.toLowerCase()} to {bp.stages.contacted}. Answering need, budget, timeline and decision maker
          moves it to {bp.stages.qualified} and onto the pipeline board.
        </p>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <Segmented
            id="leads-stage"
            value={stage}
            onChange={setStage}
            options={[
              { value: "all", label: "All", count: all.length },
              { value: "new", label: bp.stages.new, count: nNew },
              { value: "contacted", label: bp.stages.contacted, count: all.length - nNew },
            ]}
          />
          <Segmented
            id="leads-scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: "mine", label: "Mine" },
              { value: "team", label: "Team" },
            ]}
          />
          <Select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)} className="h-8 w-auto min-w-[150px] text-[13px]">
            <option value="all">All sources</option>
            {sources.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
            <Input aria-label={`Search ${v.enquiries.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-8 pl-8 text-[13px]" />
          </div>
        </div>

        {rows.length === 0 ? (
          <Empty icon={<Inbox />} title={q || source !== "all" ? "No matches" : `No ${v.enquiries.toLowerCase()} here`} action={<Button onClick={() => useUi.getState().open({ type: "enquiry" })}><Plus /> New {v.enquiry.toLowerCase()}</Button>}>
            {q || source !== "all" ? "Try a different search or filter." : "New ones appear here with an owner already assigned by the rule."}
          </Empty>
        ) : (
          <>
            {/* desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line text-[11.5px] font-medium tracking-wide text-muted uppercase">
                    <th className="py-2.5 pr-3 pl-5 font-medium">{v.enquiry}</th>
                    <th className="hidden px-3 font-medium 2xl:table-cell">Source</th>
                    <th className="px-3 font-medium">Stage</th>
                    <th className="px-3 font-medium">Owner</th>
                    <th className="px-3 font-medium">Age</th>
                    <th className="px-3 font-medium">Next step</th>
                    <th className="px-3 text-right font-medium whitespace-nowrap">Value</th>
                    <th className="pr-5 pl-3" />
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {rows.map((d, i) => (
                      <LeadRow key={d.id} d={d} i={i} onOpen={() => openDeal(d.id)} />
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
            {/* mobile cards */}
            <ul className="divide-y divide-line md:hidden">
              {rows.map((d) => {
                const a = data.accounts.find((x) => x.id === d.accountId);
                const owner = userOf(data, d.ownerId);
                return (
                  <li key={d.id}>
                    <button onClick={() => openDeal(d.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left">
                      <OrgMark name={a?.name ?? "?"} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-ink">{d.title}</span>
                        <span className="block truncate text-[12px] text-muted">
                          {a?.name} · {d.source} · {ago(d.createdAt, now)}
                        </span>
                        <span className="mt-1.5 flex items-center gap-2">
                          <StageChip stage={d.stage} bp={bp} />
                          {owner && <Avatar user={owner} size="xs" />}
                        </span>
                      </span>
                      <span className="num text-[13px] font-semibold">{inr(d.value, "compact")}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
      <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
        <Info className="size-3.5" /> Owners are assigned automatically: existing relationship first, then the sales executive with the fewest open {v.deals.toLowerCase()}. Hover an owner to see why.
      </p>
    </div>
  );
}

function LeadRow({ d, i, onOpen }: { d: Deal; i: number; onOpen: () => void }) {
  const data = useData();
  const bp = useBlueprint();
  const now = useNow();
  const a = data.accounts.find((x) => x.id === d.accountId);
  const owner = userOf(data, d.ownerId);
  const next = suggestNext(data, d, bp, now);
  const days = daysBetween(d.createdAt, now);
  const slow = d.stage === "new" && days >= STALL_DAYS.new;
  return (
    <motion.tr
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 12) * 0.025 } }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      onClick={onOpen}
      className="group cursor-pointer border-b border-line last:border-0 hover:bg-surface-2"
    >
      <td className="py-2.5 pr-3 pl-5">
        <div className="flex items-center gap-3">
          <OrgMark name={a?.name ?? "?"} size="sm" />
          <div className="min-w-0">
            <p className="max-w-[210px] truncate font-semibold text-ink group-hover:underline lg:max-w-[240px] 2xl:max-w-[320px]">{d.title}</p>
            <p className="max-w-[210px] truncate text-[12px] text-muted lg:max-w-[240px] 2xl:max-w-[320px]">
              {a?.name} · #{d.ref}
              <span className="2xl:hidden"> · {d.source}</span>
            </p>
          </div>
        </div>
      </td>
      <td className="hidden px-3 2xl:table-cell">
        <Badge>{d.source}</Badge>
      </td>
      <td className="px-3">
        <StageChip stage={d.stage} bp={bp} />
      </td>
      <td className="px-3">
        {owner && (
          <Tip label={d.assignedReason}>
            <span className="inline-flex items-center gap-1.5 text-ink-2">
              <Avatar user={owner} size="xs" />
              {owner.first}
            </span>
          </Tip>
        )}
      </td>
      <td className={cn("num px-3 whitespace-nowrap", slow ? "font-medium text-warn" : "text-muted")} title={ago(d.createdAt, now)}>
        {age(d.createdAt, now)}
      </td>
      <td className="px-3">
        <p className={cn("max-w-[170px] truncate text-[12.5px] 2xl:max-w-[240px]", next.tone === "danger" ? "text-danger" : "text-ink-2")}>{next.title}</p>
      </td>
      <td className="num px-3 text-right font-semibold whitespace-nowrap">{d.value ? inr(d.value, "compact") : <span className="text-faint">-</span>}</td>
      <td className="pr-5 pl-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        {d.stage === "new" ? (
          <Button size="xs" variant="soft" onClick={() => useUi.getState().open({ type: "activity", dealId: d.id, mode: "log" })}>
            <Phone /> Log call
          </Button>
        ) : (
          <Button size="xs" variant="soft" onClick={() => useUi.getState().open({ type: "qualify", dealId: d.id })}>
            <Sparkles /> Qualify
          </Button>
        )}
      </td>
    </motion.tr>
  );
}
