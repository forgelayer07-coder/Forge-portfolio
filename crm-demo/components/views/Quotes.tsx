"use client";
/** Quotations list: every version, with its state. Issued ones are locked; changes create a new version. */
import { motion } from "motion/react";
import { FileText, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { ago, fmtDate } from "@/domain/dates";
import { inr } from "@/domain/money";
import { quoteLabel, quoteState, quoteTotals } from "@/domain/quote";
import { userOf } from "@/domain/selectors";
import type { Quote } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useNav } from "@/lib/hooks";
import { stagger } from "@/lib/motion";
import { useBlueprint, useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { QuoteBadge } from "../features/bits";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Empty, NumberRoll, Segmented } from "../ui/Bits";
import { Card, PageHeader } from "../ui/Card";
import { Input } from "../ui/Field";

type Filter = "all" | "draft" | "awaiting" | "issued" | "accepted" | "closed";

const bucket = (q: Quote): Filter => {
  const k = quoteState(q).key;
  if (k === "awaiting") return "awaiting";
  if (k === "issued") return "issued";
  if (k === "accepted") return "accepted";
  if (k === "declined" || k === "superseded") return "closed";
  return "draft";
};

export function QuotesView() {
  const data = useData();
  const bp = useBlueprint();
  const now = useNow();
  const { openQuote } = useNav();
  const v = bp.vocab;
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return [...data.quotes]
      .filter((x) => filter === "all" || bucket(x) === filter)
      .filter((x) => {
        if (!needle) return true;
        const acc = data.accounts.find((a) => a.id === x.accountId);
        const deal = data.deals.find((d) => d.id === x.dealId);
        return `${quoteLabel(x)} ${acc?.name ?? ""} ${deal?.title ?? ""}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [data, filter, q]);

  const count = (f: Filter) => data.quotes.filter((x) => bucket(x) === f).length;
  const issuedOpen = data.quotes.filter((x) => x.status === "issued").reduce((s, x) => s + quoteTotals(x, bp.company.state).grand, 0);
  const acceptedFy = data.quotes.filter((x) => x.status === "accepted").reduce((s, x) => s + quoteTotals(x, bp.company.state).grand, 0);
  const tiles = [
    { label: "Drafts in progress", value: <NumberRoll value={count("draft")} />, hint: "Editable until issued" },
    { label: "Awaiting approval", value: <NumberRoll value={count("awaiting")} />, hint: "Discount above the owner's limit" },
    { label: "Issued, open", value: <NumberRoll value={issuedOpen} kind="inr" />, hint: "With GST, waiting for the decision" },
    { label: "Accepted", value: <NumberRoll value={acceptedFy} kind="inr" />, hint: "With GST, won from a quote" },
  ];

  return (
    <div>
      <PageHeader title={v.quotes} sub={`GST worked out per line. Issued ${v.quotes.toLowerCase()} are locked; a change creates a new version.`} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t, i) => (
          <motion.div key={t.label} {...stagger(i)}>
            <Card className="px-4 py-3.5">
              <p className="text-[12px] text-muted">{t.label}</p>
              <p className="display mt-1 text-[22px] font-semibold text-ink">{t.value}</p>
              <p className="text-[11.5px] text-faint">{t.hint}</p>
            </Card>
          </motion.div>
        ))}
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <Segmented
            id="quotes-filter"
            value={filter}
            onChange={setFilter}
            className="max-w-full overflow-x-auto"
            options={[
              { value: "all", label: "All", count: data.quotes.length },
              { value: "draft", label: "Drafts", count: count("draft") },
              { value: "awaiting", label: "Awaiting", count: count("awaiting") },
              { value: "issued", label: "Issued", count: count("issued") },
              { value: "accepted", label: "Accepted", count: count("accepted") },
              { value: "closed", label: "Closed", count: count("closed") },
            ]}
          />
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
            <Input aria-label={`Search ${v.quotes.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Number, customer or title" className="h-8 pl-8 text-[13px]" />
          </div>
        </div>
        {rows.length === 0 ? (
          <Empty icon={<FileText />} title="Nothing here">
            Try another filter.
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-[11.5px] font-medium tracking-wide text-muted uppercase">
                  <th className="py-2.5 pr-3 pl-5 font-medium">Number</th>
                  <th className="px-3 font-medium">{v.account}</th>
                  <th className="px-3 font-medium">Status</th>
                  <th className="px-3 font-medium">Valid until</th>
                  <th className="px-3 font-medium">Prepared by</th>
                  <th className="px-3 font-medium">Updated</th>
                  <th className="pr-5 pl-3 text-right font-medium">Total (with GST)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x, i) => {
                  const acc = data.accounts.find((a) => a.id === x.accountId);
                  const deal = data.deals.find((d) => d.id === x.dealId);
                  const by = userOf(data, x.createdBy);
                  const expired = x.status === "issued" && x.validUntilAt < now;
                  return (
                    <motion.tr
                      key={x.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1, transition: { delay: Math.min(i, 14) * 0.02 } }}
                      onClick={() => openQuote(x.id)}
                      className="group cursor-pointer border-b border-line last:border-0 hover:bg-surface-2"
                    >
                      <td className="py-2.5 pr-3 pl-5">
                        <p className="font-mono text-[12.5px] font-medium text-ink group-hover:underline">{quoteLabel(x)}</p>
                        <p className="text-[11.5px] text-muted">v{x.version} · {x.lines.length} lines</p>
                      </td>
                      <td className="px-3">
                        <div className="flex items-center gap-2.5">
                          <OrgMark name={acc?.name ?? "?"} size="sm" />
                          <div className="min-w-0">
                            <p className="max-w-[260px] truncate font-medium text-ink">{acc?.name}</p>
                            <p className="max-w-[260px] truncate text-[12px] text-muted">{deal?.title}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3">
                        <QuoteBadge q={x} />
                      </td>
                      <td className={cn("px-3 whitespace-nowrap", expired ? "font-medium text-danger" : "text-muted")}>
                        {fmtDate(x.validUntilAt)}
                        {expired && " · expired"}
                      </td>
                      <td className="px-3">{by && <span className="inline-flex items-center gap-1.5 text-ink-2"><Avatar user={by} size="xs" /> {by.first}</span>}</td>
                      <td className="px-3 whitespace-nowrap text-muted">{ago(x.updatedAt, now)}</td>
                      <td className="num pr-5 pl-3 text-right font-semibold">{inr(quoteTotals(x, bp.company.state).grand)}</td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
