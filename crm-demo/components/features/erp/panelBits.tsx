"use client";
/** The frame every operations drawer shares: header, scrolling body, key facts, timeline, and the "next step" callout. */
import { ArrowRight, X } from "lucide-react";
import type { ReactNode } from "react";
import type { Fact, Id } from "@/domain/types";
import { ROLE_LABEL } from "@/domain/policy";
import type { NextAction } from "@/domain/erp/selectors";
import { cn } from "@/lib/cn";
import { useIntent, useNav } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { Button } from "../../ui/Button";
import { Empty } from "../../ui/Bits";
import { FactRow, Section } from "../bits";

export function PanelShell({
  eyebrow, icon, title, sub, badges, actions, children,
}: {
  eyebrow: ReactNode;
  icon: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { closeDrawer } = useNav();
  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-line px-5 pt-4 pb-4">
        <div className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-surface-3 text-ink-2 [&_svg]:size-4">{icon}</span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-muted">{eyebrow}</span>
          {actions}
          <Button variant="ghost" size="icon-sm" onClick={closeDrawer} aria-label="Close">
            <X />
          </Button>
        </div>
        <h2 className="display mt-3 text-[21px] leading-tight font-semibold text-ink">{title}</h2>
        {sub && <div className="mt-1 text-[13px] text-muted">{sub}</div>}
        {badges && <div className="mt-2.5 flex flex-wrap items-center gap-1.5">{badges}</div>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8">{children}</div>
    </div>
  );
}

export function NotFound({ what }: { what: string }) {
  const { closeDrawer } = useNav();
  return (
    <div className="grid h-full place-items-center">
      <Empty icon={<X />} title={`${what} not found`} action={<Button onClick={closeDrawer}>Close</Button>}>
        It may have been removed when the demo was reset, or this industry doesn&apos;t have it.
      </Empty>
    </div>
  );
}

/** Label / value pairs in a tidy grid */
export function Facts({ items, className }: { items: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl border border-line bg-surface-2 p-4 sm:grid-cols-3", className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="min-w-0">
          <dt className="text-[11.5px] text-muted">{k}</dt>
          <dd className="mt-0.5 truncate text-[13px] font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "Next: Start WO-3010 · Production supervisor" with the button that does it */
export function NextCallout({ next, className }: { next: NextAction | null; className?: string }) {
  const run = useIntent();
  if (!next) return null;
  return (
    <div className={cn("mt-4 flex items-center gap-3 rounded-2xl border border-[var(--viz-1)]/30 bg-accent-soft/60 px-4 py-3", className)}>
      <ArrowRight className="size-4 shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-ink">{next.label}</p>
        <p className="text-[11.5px] text-muted">{next.role ? `Done by: ${ROLE_LABEL[next.role]}` : "Anyone can do this"}</p>
      </div>
      <Button size="sm" variant="primary" onClick={() => run(next.intent)}>
        {next.label.split(" ")[0]}
      </Button>
    </div>
  );
}

/** The ledger entries about these records, newest first */
export function Timeline({ ids, title = "Timeline" }: { ids: Id[]; title?: string }) {
  const data = useData();
  const now = useNow();
  const set = new Set(ids);
  const facts: Fact[] = data.facts.filter((f) => set.has(f.entityId)).sort((a, b) => b.at - a.at).slice(0, 40);
  return (
    <Section title={title}>
      {facts.length === 0 ? (
        <p className="text-[13px] text-muted">Nothing recorded yet.</p>
      ) : (
        <ol className="mt-1">
          {facts.map((f, k) => (
            <FactRow key={f.id} f={f} data={data} now={now} last={k === facts.length - 1} />
          ))}
        </ol>
      )}
    </Section>
  );
}

/** A compact table for drawer sections */
export function MiniTable({ head, rows, className }: { head: ReactNode[]; rows: ReactNode[][]; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-xl border border-line", className)}>
      <table className="w-full text-left text-[12.5px]">
        <thead className="bg-surface-2 text-[11.5px] text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={i} className={cn("px-3 py-2 font-medium whitespace-nowrap", i > 0 && "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i} className="align-top">
              {r.map((c, j) => (
                <td key={j} className={cn("px-3 py-2", j > 0 && "num text-right whitespace-nowrap")}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
