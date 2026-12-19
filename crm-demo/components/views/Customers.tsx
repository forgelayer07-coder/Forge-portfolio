"use client";
/** Customers: one identity per account, with relationship health and value at a glance. */
import { motion } from "motion/react";
import { Building, Plus, Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { ago } from "@/domain/dates";
import { inr } from "@/domain/money";
import { accountHealth, accountStats, userOf, type Scope } from "@/domain/selectors";
import { cn } from "@/lib/cn";
import { useNav } from "@/lib/hooks";
import { stagger } from "@/lib/motion";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Empty, Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, PageHeader } from "../ui/Card";
import { Input, Select } from "../ui/Field";

type Health = "all" | "Active" | "Cooling" | "Dormant" | "New";

export function CustomersView() {
  const actor = useActor();
  return <Customers key={actor.id} />;
}

function Customers() {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const { openAccount } = useNav();
  const v = bp.vocab;
  const [q, setQ] = useState("");
  const [segment, setSegment] = useState("all");
  const [health, setHealth] = useState<Health>("all");
  const [scope, setScope] = useState<Scope>("team");

  const rows = useMemo(
    () =>
      data.accounts.map((a) => ({
        a,
        stats: accountStats(data, a.id),
        health: accountHealth(data, a.id, now),
        contacts: data.contacts.filter((c) => c.accountId === a.id).length,
      })),
    [data, now],
  );
  const shown = rows
    .filter((r) => scope === "team" || r.a.ownerId === actor.id)
    .filter((r) => segment === "all" || r.a.segment === segment)
    .filter((r) => health === "all" || r.health.label === health)
    .filter((r) => !q.trim() || `${r.a.name} ${r.a.city} ${r.a.segment}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((x, y) => y.stats.openValue + y.stats.wonValue - (x.stats.openValue + x.stats.wonValue));
  const segments = [...new Set(data.accounts.map((a) => a.segment))].sort();
  const n = (h: Health) => rows.filter((r) => r.health.label === h).length;

  return (
    <div>
      <PageHeader
        title={v.accounts}
        sub={`${data.accounts.length} ${v.accounts.toLowerCase()} · ${data.contacts.length} people · every thread, quote and touchpoint on one record`}
        actions={
          <Button variant="primary" onClick={() => useUi.getState().open({ type: "enquiry" })}>
            <Plus /> New {v.enquiry.toLowerCase()}
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          id="cust-health"
          value={health}
          onChange={setHealth}
          options={[
            { value: "all", label: "All", count: rows.length },
            { value: "Active", label: "Active", count: n("Active") },
            { value: "Cooling", label: "Cooling", count: n("Cooling") },
            { value: "Dormant", label: "Dormant", count: n("Dormant") },
          ]}
        />
        <Segmented
          id="cust-scope"
          value={scope}
          onChange={setScope}
          options={[
            { value: "mine", label: "Mine" },
            { value: "team", label: "Team" },
          ]}
        />
        <Select aria-label="Segment" value={segment} onChange={(e) => setSegment(e.target.value)} className="h-8 w-auto min-w-[150px] text-[13px]">
          <option value="all">All segments</option>
          {segments.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
          <Input aria-label={`Search ${v.accounts.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, city or segment" className="h-8 pl-8 text-[13px]" />
        </div>
      </div>

      {shown.length === 0 ? (
        <Card>
          <Empty icon={<Building />} title="No matches">
            Try another filter.
          </Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ a, stats, health: h, contacts }, i) => {
            const owner = userOf(data, a.ownerId);
            return (
              <motion.button
                key={a.id}
                {...stagger(i, 0.025)}
                whileHover={{ y: -3 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                onClick={() => openAccount(a.id)}
                className="group rounded-2xl border border-line bg-surface p-4 text-left shadow-card transition-shadow hover:shadow-lift"
              >
                <div className="flex items-start gap-3">
                  <OrgMark name={a.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-ink group-hover:underline">{a.name}</p>
                    <p className="truncate text-[12px] text-muted">
                      {a.segment} · {a.city}
                    </p>
                  </div>
                  <Badge tone={h.tone} dot>
                    {h.label}
                  </Badge>
                </div>
                <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl bg-surface-2 px-3 py-2.5">
                  <div>
                    <p className="text-[11px] text-muted">Open</p>
                    <p className={cn("num text-[13px] font-semibold", stats.openValue ? "text-ink" : "text-faint")}>{stats.openValue ? inr(stats.openValue, "compact") : "-"}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted">Won</p>
                    <p className={cn("num text-[13px] font-semibold", stats.wonValue ? "text-ink" : "text-faint")}>{stats.wonValue ? inr(stats.wonValue, "compact") : "-"}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted">Last touch</p>
                    <p className="text-[12.5px] font-medium text-ink-2">{stats.lastActivityAt ? ago(stats.lastActivityAt, now) : "-"}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-[12px] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="size-3.5" /> {contacts} {contacts === 1 ? "person" : "people"} · {stats.deals.length} {stats.deals.length === 1 ? v.deal.toLowerCase() : v.deals.toLowerCase()}
                  </span>
                  {owner && (
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar user={owner} size="xs" /> {owner.first}
                    </span>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}
