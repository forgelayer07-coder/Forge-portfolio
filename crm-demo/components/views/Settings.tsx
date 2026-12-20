"use client";
/** Settings: the industry blueprint, pipeline rules, roles and limits, appearance, and the demo data. */
import { motion } from "motion/react";
import { ArrowUpRight, Check, Database, Moon, Palette, Repeat, RotateCcw, ShieldCheck, SquareKanban, Sun, UserRoundCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BLUEPRINTS, INDUSTRY_ORDER, lc } from "@/domain/blueprints";
import { DISCOUNT_LIMIT, ROLE_LABEL, ROLE_SUMMARY, isOpsRole } from "@/domain/policy";
import { erpOf } from "@/domain/erp/config";
import { inr } from "@/domain/money";
import { EWAY_LIMIT } from "@/domain/erp/docs";
import { PROBABILITY, STAGE_ORDER, STALL_DAYS } from "@/domain/stages";
import type { IndustryId, StageId } from "@/domain/types";
import { WEBSITE_URL } from "@/lib/config";
import { cn } from "@/lib/cn";
import { useIntent, useTheme } from "@/lib/hooks";
import { INDUSTRY_ICON } from "@/lib/icons";
import { stagger } from "@/lib/motion";
import { applyTheme } from "@/lib/theme";
import { useActor, useBlueprint, useCrm, useData } from "@/store/crm";
import { useUi } from "@/store/ui";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Card, CardHead, PageHeader } from "../ui/Card";
import { Modal } from "../ui/Overlay";

export function SettingsView() {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const theme = useTheme();
  const intent = useIntent();
  const router = useRouter();
  const [pending, setPending] = useState<IndustryId | null>(null);
  const v = bp.vocab;
  const target = pending ? BLUEPRINTS[pending] : null;

  const rule: Record<StageId, string> = {
    new: `Every ${lc(v.enquiry)} starts here, with an owner picked by the assignment rule.`,
    contacted: "Needs a logged call, meeting, visit, email or WhatsApp. Logging the first one moves it here automatically.",
    qualified: "Needs need, budget, timeline and decision maker.",
    analysis: `Understanding the requirement in detail, usually with a ${lc(bp.visit)}.`,
    proposal: `Needs an issued ${lc(v.quote)}. Issuing one moves the ${lc(v.deal)} here automatically.`,
    negotiation: `Commercial discussion on the issued ${lc(v.quote)}.`,
    won: `Needs an issued ${lc(v.quote)}. Marks it accepted and cancels open follow-ups.`,
    lost: "Needs a reason. Managers can reopen it later.",
  };

  const switchTo = () => {
    if (!pending) return;
    useCrm.getState().setup(pending);
    useUi.getState().push({ kind: "ok", title: `Switched to ${BLUEPRINTS[pending].name}`, detail: `Words, stages, ${lc(BLUEPRINTS[pending].vocab.products)} and sample data now belong to ${BLUEPRINTS[pending].company.short}.`, duration: 5000 });
    setPending(null);
    router.push("/");
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" sub="The same core, configured by a blueprint per industry. No code changes between industries." />

      <motion.section id="industry" {...stagger(0)} className="scroll-mt-24">
        <Card>
          <CardHead icon={<Repeat />} title="Industry blueprint" sub="Changes the words, stages, sources, products, terms and sample data" />
          <div className="grid grid-cols-2 gap-2.5 px-5 pb-5 md:grid-cols-4">
            {INDUSTRY_ORDER.map((id) => {
              const b = BLUEPRINTS[id];
              const Icon = INDUSTRY_ICON[id];
              const on = id === bp.id;
              return (
                <button
                  key={id}
                  onClick={() => !on && setPending(id)}
                  aria-current={on}
                  className={cn(
                    "group relative rounded-xl border p-3.5 text-left transition",
                    on ? "border-accent/50 bg-accent-soft/60 shadow-[0_0_0_3px_color-mix(in_oklab,var(--brand)_30%,transparent)]" : "border-line hover:-translate-y-0.5 hover:border-line-2 hover:shadow-card",
                  )}
                >
                  <span className={cn("grid size-9 place-items-center rounded-lg", on ? "bg-brand text-on-brand" : "bg-surface-3 text-ink-2 group-hover:text-ink")}>
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="mt-2.5 block text-[13.5px] font-semibold text-ink">{b.name}</span>
                  <span className="block truncate text-[12px] text-muted">{b.company.short}</span>
                  <span className="mt-1 block truncate text-[11px] font-medium text-faint">{erpOf(id) ? (erpOf(id)!.make ? "CRM + full ERP" : "CRM + stock, dispatch, billing") : "CRM"}</span>
                  {on && (
                    <Badge tone="accent" className="absolute top-3 right-3" icon={<Check />}>
                      Current
                    </Badge>
                  )}
                </button>
              );
            })}
          </div>
        </Card>
      </motion.section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <motion.section id="pipeline" {...stagger(1)} className="scroll-mt-24">
          <Card className="h-full">
            <CardHead icon={<SquareKanban />} title="Pipeline and its rules" sub={`From the ${bp.name} blueprint. The rules are checked before every move.`} />
            <ol className="px-5 pb-4">
              {STAGE_ORDER.map((s, i) => (
                <li key={s} className="flex gap-3 border-b border-line py-2.5 last:border-0">
                  <span className={cn("num grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold", s === "won" ? "bg-brand text-on-brand" : s === "lost" ? "bg-danger-soft text-danger" : "bg-surface-3 text-ink-2")}>
                    {s === "lost" ? "×" : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink">
                      {bp.stages[s]}
                      <span className="text-[11.5px] font-normal text-muted">
                        {PROBABILITY[s]}% probability{s in STALL_DAYS && s !== "won" && s !== "lost" ? ` · goes quiet after ${STALL_DAYS[s]} day${STALL_DAYS[s] === 1 ? "" : "s"}` : ""}
                      </span>
                    </p>
                    <p className="text-[12.5px] text-ink-2">{rule[s]}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </motion.section>

        <motion.section id="roles" {...stagger(2)} className="scroll-mt-24">
          <Card className="h-full">
            <CardHead icon={<ShieldCheck />} title="People, roles and limits" sub="Checked by the core on every action, not just hidden buttons" />
            <ul className="px-3 pb-3">
              {data.users.map((u) => (
                <li key={u.id} className={cn("flex items-center gap-3 rounded-xl px-2 py-2.5", u.id === actor.id && "bg-accent-soft/60")}>
                  <Avatar user={u} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink">
                      {u.name} <span className="font-normal text-muted">· {u.title}</span>
                    </p>
                    <p className="truncate text-[12px] text-muted">
                      {ROLE_LABEL[u.role]}: {ROLE_SUMMARY[u.role]}
                    </p>
                  </div>
                  {isOpsRole(u.role) ? (
                    <Badge tone="hold">Operations</Badge>
                  ) : (
                    <Badge tone={u.role === "owner" ? "accent" : u.role === "ops" ? "neutral" : "info"}>{u.role === "owner" ? "Any %" : u.role === "ops" ? "Products" : `${DISCOUNT_LIMIT[u.role]}%`}</Badge>
                  )}
                  {u.id === actor.id ? (
                    <Badge tone="accent">You</Badge>
                  ) : (
                    <Button size="xs" variant="ghost" onClick={() => intent({ type: "switch-user", userId: u.id })}>
                      <UserRoundCog /> Act as
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </motion.section>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <motion.section {...stagger(3)}>
          <Card className="h-full">
            <CardHead icon={<Palette />} title="Appearance" sub="Light by default. Dark for long evenings." />
            <div className="px-5 pb-5">
              <Segmented
                id="theme"
                value={theme}
                onChange={(t) => applyTheme(t)}
                options={[
                  { value: "light", label: <><Sun /> Light</> },
                  { value: "dark", label: <><Moon /> Dark</> },
                ]}
              />
              <p className="mt-3 text-[12.5px] text-muted">Animations follow your system&apos;s reduced-motion setting.</p>
            </div>
          </Card>
        </motion.section>

        <motion.section id="demo" {...stagger(4)} className="scroll-mt-24">
          <Card className="h-full">
            <CardHead icon={<Database />} title="Demo data" sub="Fictional, generated, and stored only in this browser" />
            <div className="px-5 pb-5">
              <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                {[
                  [v.deals, data.deals.length],
                  [v.accounts, data.accounts.length],
                  ["People", data.contacts.length],
                  [v.quotes, data.quotes.length],
                  ["Activities", data.activities.length],
                  ["Ledger", data.facts.length],
                ].map(([k, n]) => (
                  <div key={k as string} className="rounded-xl bg-surface-2 px-2 py-2.5">
                    <dd className="num display text-[18px] font-semibold text-ink">{n}</dd>
                    <dt className="truncate text-[11px] text-muted">{k}</dt>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => useUi.getState().open({ type: "reset" })}>
                  <RotateCcw /> Reset demo
                </Button>
                <Button variant="ghost" onClick={() => window.location.assign(WEBSITE_URL)}>
                  Back to the website <ArrowUpRight />
                </Button>
              </div>
            </div>
          </Card>
        </motion.section>
      </div>

      <OpsRules />

      <Modal
        open={!!pending}
        onClose={() => setPending(null)}
        size="sm"
        icon={<Repeat />}
        title={target ? `Switch to ${target.name}?` : "Switch industry"}
        sub={target?.line}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={switchTo}>
              Switch industry
            </Button>
          </>
        }
      >
        {target && (
          <div className="space-y-3 text-[13px] text-ink-2">
            <p>
              The demo reloads as <b className="font-semibold text-ink">{target.company.name}</b>, {target.company.city}. The changes you made here are replaced.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[target.vocab.enquiry, target.vocab.deal, target.vocab.quote, target.vocab.account, target.vocab.product].map((w) => (
                <Badge key={w}>{w}</Badge>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** The operations rules the core enforces, written out (every one also explains itself when it blocks an action) */
function OpsRules() {
  const data = useData();
  const cfg = erpOf(data.workspace.industry);
  if (!data.erp || !cfg) return null;
  const rules = [
    ["Stock", "On hand is the sum of the stock ledger; nobody types it in. Stock can never go below zero, and corrections need the director."],
    ["Purchase", `Up to ${inr(cfg.purchaseLimit * 100, "compact")} the purchase officer orders alone; above that the director approves. Goods are received only against an approved order, never more than ordered.`],
    ...(cfg.make
      ? [
          ["Production", "A job starts only when all its material is reserved; starting it issues the material. Stations are recorded in order."],
          ["Quality", "Only the QC inspector decides. A batch with a failed check never reaches finished goods: it goes back for rework or to scrap."],
        ]
      : []),
    ["Dispatch", `The GST invoice is raised as the goods leave; above ${inr(EWAY_LIMIT, "compact")} an e-way bill (simulated) goes with it. Invoices can't be undone.`],
    ["Credit", `${cfg.advancePct ? `${cfg.advancePct}% advance with the order, ` : ""}${cfg.creditDays} days' credit. A customer with an invoice more than ${cfg.holdAfterDays} days overdue goes on credit hold until it's paid or accounts releases it with a reason.`],
  ];
  return (
    <motion.section id="operations" {...stagger(4)} className="mt-5 scroll-mt-24">
      <Card>
        <CardHead icon={<ShieldCheck />} title="Operations rules" sub="Checked by the core on every action, in every view" />
        <ul className="grid gap-x-6 px-5 pb-4 md:grid-cols-2">
          {rules.map(([k, v]) => (
            <li key={k} className="border-b border-line py-2.5 last:border-0 md:[&:nth-last-child(2)]:border-0">
              <p className="text-[13px] font-semibold text-ink">{k}</p>
              <p className="text-[12.5px] text-ink-2">{v}</p>
            </li>
          ))}
        </ul>
      </Card>
    </motion.section>
  );
}
