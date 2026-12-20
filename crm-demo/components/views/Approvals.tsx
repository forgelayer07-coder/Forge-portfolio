"use client";
/** Approvals: discount requests above someone's limit. A decision is pinned to the exact content it saw. */
import { AnimatePresence, motion } from "motion/react";
import { Check, CircleCheckBig, CircleX, PackageOpen, ShieldCheck, SlidersHorizontal, UserRoundCog } from "lucide-react";
import { useState } from "react";
import { decideApproval } from "@/domain/commands";
import { ago } from "@/domain/dates";
import { inr, pct } from "@/domain/money";
import { DISCOUNT_LIMIT, ROLE_LABEL, can } from "@/domain/policy";
import { fingerprint, quoteLabel, quoteTotals } from "@/domain/quote";
import { approvalsFor, pendingApprovals, userOf } from "@/domain/selectors";
import { decidePurchaseOrder } from "@/domain/erp/commands";
import { erpOf } from "@/domain/erp/config";
import { poView } from "@/domain/erp/selectors";
import { canOps } from "@/domain/erp/policy";
import { DocChip } from "../ops/bits";
import type { Quote } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct, useIntent, useNav } from "@/lib/hooks";
import { stagger } from "@/lib/motion";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Empty } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, CardHead, PageHeader } from "../ui/Card";
import { Input } from "../ui/Field";

export function ApprovalsView() {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const mine = approvalsFor(data, actor);
  const pending = pendingApprovals(data).sort((a, b) => Number(mine.includes(b)) - Number(mine.includes(a)) || a.approval!.requestedAt - b.approval!.requestedAt);
  const decided = data.quotes
    .filter((q) => q.approval && q.approval.status !== "pending" && q.approval.decidedAt && now - q.approval.decidedAt < 45 * 86_400_000)
    .sort((a, b) => b.approval!.decidedAt! - a.approval!.decidedAt!)
    .slice(0, 8);

  return (
    <div>
      <PageHeader
        title="Approvals"
        sub={mine.length ? `${mine.length} waiting for your decision · ${actor.name}, limit ${DISCOUNT_LIMIT[actor.role] === 100 ? "any discount" : `${DISCOUNT_LIMIT[actor.role]}%`}` : "Nothing waiting for you right now"}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <OpsApprovals />
          {pending.length === 0 && (
            <Card>
              <Empty icon={<CircleCheckBig />} title="No requests waiting">
                When someone quotes a discount above their limit, the request lands here with the reason.
              </Empty>
            </Card>
          )}
          <AnimatePresence initial={false}>
            {pending.map((q, i) => (
              <motion.div key={q.id} layout {...stagger(i)} exit={{ opacity: 0, x: 40, transition: { duration: 0.22 } }}>
                <RequestCard q={q} mayDecide={mine.includes(q)} />
              </motion.div>
            ))}
          </AnimatePresence>

          {decided.length > 0 && (
            <Card>
              <CardHead title="Decided recently" sub="Last 45 days" />
              <ul className="divide-y divide-line px-5 pb-2">
                {decided.map((q) => {
                  const a = q.approval!;
                  const by = a.approverId ? userOf(data, a.approverId) : undefined;
                  return (
                    <li key={q.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                      <Badge tone={a.status === "approved" ? "ok" : "danger"} icon={a.status === "approved" ? <Check /> : <CircleX />}>
                        {a.status === "approved" ? "Approved" : "Declined"}
                      </Badge>
                      <span className="min-w-0 flex-1 truncate text-ink-2">
                        {pct(a.discountPct)} on {data.accounts.find((x) => x.id === q.accountId)?.name} · <span className="font-mono text-[12px]">{quoteLabel(q)}</span>
                      </span>
                      <span className="shrink-0 text-[12px] text-muted">
                        {by?.first} · {ago(a.decidedAt!, now)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>

        <Card className="h-fit">
          <CardHead icon={<ShieldCheck />} title="How approval works" />
          <div className="space-y-4 px-5 pb-5 text-[12.5px] text-ink-2">
            <table className="w-full">
              <tbody>
                {(["exec", "manager", "owner", "ops"] as const).map((r) => (
                  <tr key={r} className="border-b border-line last:border-0">
                    <td className="py-2">{ROLE_LABEL[r]}</td>
                    <td className="num py-2 text-right font-semibold text-ink">{r === "owner" ? "Any" : r === "ops" ? "None" : `Up to ${DISCOUNT_LIMIT[r]}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="space-y-2.5">
              {[
                "Within your own limit you issue directly. Above it, a manager decides.",
                "Nobody approves their own request.",
                "An approval is tied to the exact lines and terms it saw. Edit the quote and it needs approving again.",
                `Issued ${bp.vocab.quotes.toLowerCase()} never change. A new price means a new version.`,
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-accent" /> {t}
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>
    </div>
  );
}

function RequestCard({ q, mayDecide }: { q: Quote; mayDecide: boolean }) {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const now = useNow();
  const act = useAct();
  const intent = useIntent();
  const { openQuote } = useNav();
  const [comment, setComment] = useState("");
  const a = q.approval!;
  const requester = userOf(data, a.requestedBy);
  const account = data.accounts.find((x) => x.id === q.accountId);
  const deal = data.deals.find((x) => x.id === q.dealId);
  const t = quoteTotals(q, bp.company.state);
  const stale = a.hash !== fingerprint(q);
  const deciders = data.users.filter((u) => u.id !== a.requestedBy && can.approve(u, a.discountPct) && u.id !== actor.id);
  return (
    <Card className={cn("overflow-hidden", mayDecide && "border-violet/30 shadow-[0_0_0_4px_color-mix(in_oklab,var(--violet)_10%,transparent)]")}>
      <div className="flex flex-wrap items-start gap-4 px-5 pt-4">
        <OrgMark name={account?.name ?? "?"} size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-semibold text-ink">{account?.name}</p>
          <p className="truncate text-[12.5px] text-muted">
            {deal?.title} · <span className="font-mono">{quoteLabel(q)}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="num display text-[22px] leading-none font-semibold text-ink">{pct(a.discountPct)}</p>
          <p className="mt-1 text-[11.5px] text-muted">discount requested</p>
        </div>
      </div>
      <div className="mx-5 mt-3 grid grid-cols-3 gap-2 rounded-xl bg-surface-2 p-3 text-[12px]">
        <div>
          <p className="text-muted">Grand total</p>
          <p className="num font-semibold text-ink">{inr(t.grand, "compact")}</p>
        </div>
        <div>
          <p className="text-muted">Discount value</p>
          <p className="num font-semibold text-ink">{inr(t.discount, "compact")}</p>
        </div>
        <div>
          <p className="text-muted">Requester&apos;s limit</p>
          <p className="num font-semibold text-ink">{requester ? `${DISCOUNT_LIMIT[requester.role]}%` : "-"}</p>
        </div>
      </div>
      <div className="flex items-start gap-3 px-5 pt-3">
        {requester && <Avatar user={requester} size="md" />}
        <p className="text-[12.5px] text-ink-2">
          <b className="font-semibold text-ink">{requester?.first}</b> · {ago(a.requestedAt, now)}
          {a.note && <span className="mt-1 block rounded-lg border border-line px-2.5 py-1.5">“{a.note}”</span>}
        </p>
      </div>
      {stale && <p className="mx-5 mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[12px] text-warn">Edited after the request. The requester needs to ask again for the current version.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line bg-surface-2/60 px-5 py-3">
        {mayDecide && !stale ? (
          <>
            <Input aria-label="Comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comment (needed to decline)" className="h-8 min-w-[200px] flex-1 text-[13px]" />
            <Button size="sm" variant="primary" onClick={() => act(decideApproval, { quoteId: q.id, decision: "approved", comment })}>
              <Check /> Approve
            </Button>
            <Button size="sm" variant="secondary" onClick={() => act(decideApproval, { quoteId: q.id, decision: "rejected", comment })}>
              <CircleX /> Decline
            </Button>
          </>
        ) : (
          <>
            <span className="flex-1 text-[12.5px] text-muted">
              {stale ? "Waiting for a fresh request." : actor.id === a.requestedBy ? "Your request. Someone else decides." : `Above your limit. ${deciders.map((u) => u.first).join(" or ")} can decide.`}
            </span>
            {!stale &&
              deciders.slice(0, 2).map((u) => (
                <Button key={u.id} size="sm" variant="secondary" onClick={() => intent({ type: "switch-user", userId: u.id })}>
                  <UserRoundCog /> Act as {u.first}
                </Button>
              ))}
          </>
        )}
        <Button size="sm" variant="ghost" onClick={() => openQuote(q.id)}>
          Open {bp.vocab.quote.toLowerCase()}
        </Button>
      </div>
    </Card>
  );
}

/** Purchase orders above the purchase officer's limit, and stock corrections: the director decides */
function OpsApprovals() {
  const data = useData();
  const actor = useActor();
  const now = useNow();
  const act = useAct();
  const run = useIntent();
  const { openDoc } = useNav();
  const erp = data.erp;
  const cfg = erpOf(data.workspace.industry);
  if (!erp || !cfg) return null;
  const pos = erp.purchaseOrders.filter((p) => p.status === "awaiting").sort((a, b) => a.createdAt - b.createdAt);
  const adjs = erp.adjustments.filter((a) => a.status === "pending");
  if (!pos.length && !adjs.length) return null;
  const may = canOps(actor, "approvePo");
  return (
    <Card>
      <CardHead
        icon={<PackageOpen />}
        title="Operations"
        sub={may ? `${pos.length + adjs.length} waiting for you as director` : `${pos.length + adjs.length} waiting for the director`}
      />
      <ul className="space-y-2 px-4 pb-4">
        {pos.map((p) => {
          const v = poView(data, p, now);
          const who = userOf(data, p.approval?.requestedBy ?? p.createdBy);
          return (
            <li key={p.id} className="rounded-2xl border border-warn/30 bg-warn-soft/30 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <DocChip number={p.number} />
                <span className="text-[13.5px] font-semibold text-ink">{v.supplier.name}</span>
                <Badge tone="warn" className="ml-auto">
                  {inr(v.value, "compact")} · limit {inr(cfg.purchaseLimit * 100, "compact")}
                </Badge>
              </div>
              <p className="mt-1.5 text-[12.5px] text-ink-2">{v.lines.map((l) => `${l.line.qty} × ${l.item.name}`).join(", ")}</p>
              <p className="mt-0.5 text-[12px] text-muted">
                “{p.reason}” · {who?.first}, {ago(p.approval?.requestedAt ?? p.createdAt, now)}
              </p>
              <div className="mt-2.5 flex gap-2">
                {may ? (
                  <>
                    <Button size="sm" variant="primary" onClick={() => act(decidePurchaseOrder, { poId: p.id, decision: "approved", comment: "" })}>
                      <Check /> Approve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openDoc(p.number)}>
                      Decline with a comment…
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => openDoc(p.number)}>
                    Open
                  </Button>
                )}
              </div>
            </li>
          );
        })}
        {adjs.map((a) => {
          const item = erp.items.find((i) => i.id === a.itemId)!;
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3.5">
              <SlidersHorizontal className="size-4 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-ink">
                  {a.number}: {a.qty > 0 ? "+" : ""}
                  {a.qty} {item.name}
                </span>
                <span className="block truncate text-[12px] text-muted">
                  “{a.reason}” · {userOf(data, a.requestedBy)?.first}
                </span>
              </span>
              <Button size="sm" variant="secondary" onClick={() => run({ type: "decide-adjustment", adjustmentId: a.id })}>
                Review
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
