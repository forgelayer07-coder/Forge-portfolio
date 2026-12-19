"use client";
/**
 * The small task dialogs: log/plan activity, qualify, mark lost, promise, reassign, reset, shortcuts.
 * Each one is a thin form over a domain command; rules and permissions live in the domain, not here.
 */
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, Check, CircleX, Flag, Info, Keyboard, RotateCcw, Sparkles, UserRoundCog } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { addPromise, logActivity, moveStage, qualify, reassign, snoozeOptions } from "@/domain/commands";
import { inr, rupees } from "@/domain/money";
import { ROLE_LABEL } from "@/domain/policy";
import { accountOf, dealOf, sellers } from "@/domain/selectors";
import { LEAD_STAGES, isOpen } from "@/domain/stages";
import type { ActivityType, Id, PromiseDirection } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct } from "@/lib/hooks";
import { ACTIVITY_ICON, ACTIVITY_LABEL } from "@/lib/icons";
import { useBlueprint, useCrm, useData } from "@/store/crm";
import { useNow, useUi, type Dialog } from "@/store/ui";
import { Avatar } from "../ui/Avatar";
import { Meter, Segmented } from "../ui/Bits";
import { Button, type ButtonVariant } from "../ui/Button";
import { Field, Input, Kbd, Textarea } from "../ui/Field";
import { Modal } from "../ui/Overlay";
import { fromLocalInput, toLocalInput } from "./bits";

// ---------------------------------------------------------------- shared

type Open = NonNullable<Dialog>;
type DialogOf<K extends Open["type"]> = Extract<Open, { type: K }>;

export function useDialog<K extends Open["type"]>(type: K): DialogOf<K> | null {
  const d = useUi((s) => s.dialog);
  return d?.type === type ? (d as DialogOf<K>) : null;
}
export const close = () => useUi.getState().close();

export function Footer({ form, label, variant = "primary", icon }: { form: string; label: string; variant?: ButtonVariant; icon?: ReactNode }) {
  return (
    <>
      <Button variant="ghost" onClick={close}>
        Cancel
      </Button>
      <Button variant={variant} type="submit" form={form}>
        {icon}
        {label}
      </Button>
    </>
  );
}

/** "Deal title · Account" line used as the dialog subtitle */
function DealLine({ dealId }: { dealId: Id }) {
  const data = useData();
  const deal = dealOf(data, dealId);
  return (
    <>
      {deal?.title}
      {deal && <> · {accountOf(data, deal.accountId)?.name}</>}
    </>
  );
}

/** Clickable suggestion chips under a field */
export function Chips({ items, value, onPick, className }: { items: string[]; value?: string; onPick: (s: string) => void; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {items.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onPick(s)}
          className={cn(
            "rounded-full border px-2.5 py-1 text-[12px] transition",
            value === s ? "border-accent/40 bg-accent-soft font-medium text-accent" : "border-line bg-surface text-ink-2 hover:border-line-2 hover:bg-surface-2",
          )}
        >
          {s}
        </button>
      ))}
    </div>
  );
}

/** Quick date choices plus a custom date-time input */
function WhenPicker({ value, onChange, id }: { value: number; onChange: (t: number) => void; id: string }) {
  const now = useNow();
  const opts = snoozeOptions(now);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {opts.map((o) => (
          <button
            key={o.label}
            type="button"
            onClick={() => onChange(o.at)}
            className={cn(
              "rounded-full border px-2.5 py-1 text-[12px] transition",
              value === o.at ? "border-accent/40 bg-accent-soft font-medium text-accent" : "border-line bg-surface text-ink-2 hover:border-line-2",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <Input id={id} type="datetime-local" value={toLocalInput(value)} onChange={(e) => e.target.value && onChange(fromLocalInput(e.target.value))} />
    </div>
  );
}

// ---------------------------------------------------------------- activity (log / plan)

const LOG_TYPES: ActivityType[] = ["call", "meeting", "visit", "email", "whatsapp", "note"];
const PLAN_TYPES: ActivityType[] = ["call", "meeting", "visit", "email", "whatsapp", "task"];

function suggestions(type: ActivityType, visit: string): string[] {
  switch (type) {
    case "call":
      return ["Discovery call", "Follow-up call", "Clarified the requirement"];
    case "meeting":
      return ["Requirement meeting", "Technical walkthrough", "Commercial discussion"];
    case "visit":
      return [visit, `${visit} with the decision maker`];
    case "email":
      return ["Sent the brochure", "Sent the detailed proposal", "Shared references"];
    case "whatsapp":
      return ["Shared the brochure on WhatsApp", "Confirmed the meeting time"];
    case "note":
      return ["Internal note", "Competitor is also quoting"];
    case "task":
      return ["Prepare pricing", "Check delivery timeline with operations"];
  }
}

export function ActivityDialog() {
  const d = useDialog("activity");
  const plan = d?.mode === "plan";
  return (
    <Modal
      open={!!d}
      onClose={close}
      title={plan ? "Plan a follow-up" : "Log an activity"}
      sub={d && <DealLine dealId={d.dealId} />}
      icon={plan ? <CalendarClock /> : <Check />}
      footer={<Footer form="f-activity" label={plan ? "Plan it" : "Save to thread"} />}
    >
      {d && <ActivityForm key={d.dealId} dealId={d.dealId} mode={d.mode} />}
    </Modal>
  );
}

function ActivityForm({ dealId, mode }: { dealId: Id; mode: "log" | "plan" }) {
  const bp = useBlueprint();
  const now = useNow();
  const act = useAct();
  const [type, setType] = useState<ActivityType>("call");
  const [subject, setSubject] = useState(suggestions("call", bp.visit)[mode === "plan" ? 1 : 0]);
  const [notes, setNotes] = useState("");
  const [due, setDue] = useState(() => snoozeOptions(now)[1]?.at ?? now);
  const types = mode === "plan" ? PLAN_TYPES : LOG_TYPES;
  const shown: ActivityType = types.includes(type) ? type : mode === "plan" ? "task" : "note";
  const all = new Set(LOG_TYPES.concat(PLAN_TYPES).flatMap((t) => suggestions(t, bp.visit)));

  const pickType = (t: ActivityType) => {
    setType(t);
    if (!subject.trim() || all.has(subject)) setSubject(suggestions(t, bp.visit)[0]);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(logActivity, { dealId, type: shown, subject: subject.trim(), notes: notes.trim(), done: mode === "log", dueAt: mode === "plan" ? due : null });
    if (o.ok) close();
  };

  return (
    <form id="f-activity" onSubmit={submit} className="space-y-4">
      <Segmented
        id="activity-mode"
        value={mode}
        onChange={(m) => useUi.getState().open({ type: "activity", dealId, mode: m })}
        options={[
          { value: "log", label: "It happened" },
          { value: "plan", label: "Plan for later" },
        ]}
      />
      <div>
        <p className="mb-1.5 text-[12.5px] font-medium text-ink-2">Type</p>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {types.map((t) => {
            const Icon = ACTIVITY_ICON[t];
            const on = t === shown;
            return (
              <button
                key={t}
                type="button"
                onClick={() => pickType(t)}
                aria-pressed={on}
                className={cn(
                  "relative flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[12px] font-medium transition",
                  on ? "border-accent/40 bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:border-line-2 hover:bg-surface-2",
                )}
              >
                <Icon className="size-4" />
                {t === "visit" ? bp.visit.split(" ")[0] : ACTIVITY_LABEL[t]}
              </button>
            );
          })}
        </div>
      </div>
      <Field label={mode === "plan" ? "What to do" : "Summary"} htmlFor="act-subject">
        <Input id="act-subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
        <Chips items={suggestions(shown, bp.visit)} value={subject} onPick={setSubject} />
      </Field>
      <AnimatePresence initial={false}>
        {mode === "plan" && (
          <motion.div key="when" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <Field label="When" htmlFor="act-when">
              <WhenPicker id="act-when" value={due} onChange={setDue} />
            </Field>
          </motion.div>
        )}
      </AnimatePresence>
      <Field label={mode === "plan" ? "Notes" : "Outcome"} htmlFor="act-notes" optional>
        <Textarea id="act-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={mode === "plan" ? "Anything to prepare?" : "What was agreed? What did they ask for?"} />
      </Field>
    </form>
  );
}

// ---------------------------------------------------------------- qualify

export function QualifyDialog() {
  const d = useDialog("qualify");
  return (
    <Modal open={!!d} onClose={close} title="Qualify" sub={d && <DealLine dealId={d.dealId} />} icon={<Sparkles />} footer={<Footer form="f-qualify" label="Save answers" />}>
      {d && <QualifyForm key={d.dealId} dealId={d.dealId} />}
    </Modal>
  );
}

const TIMELINES = ["This month", "Within 3 months", "This quarter", "Next financial year"];

function QualifyForm({ dealId }: { dealId: Id }) {
  const data = useData();
  const bp = useBlueprint();
  const act = useAct();
  const deal = dealOf(data, dealId);
  const q = deal?.qualification;
  const [need, setNeed] = useState(q?.need ?? "");
  const [budget, setBudget] = useState(q?.budget ? String(Math.round(q.budget / 100)) : deal ? String(Math.round(deal.value / 100)) : "");
  const [timeline, setTimeline] = useState(q?.timeline ?? "");
  const [dm, setDm] = useState(q?.decisionMaker ?? "");
  const canAdvance = !!deal && LEAD_STAGES.includes(deal.stage);
  const [advance, setAdvance] = useState(true);
  if (!deal) return null;
  const people = data.contacts.filter((c) => c.accountId === deal.accountId).map((c) => `${c.name} (${c.title})`);
  const answered = [need, budget, timeline, dm].filter((x) => x.trim()).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(qualify, {
      dealId,
      need: need.trim(),
      budget: budget.trim() ? rupees(Number(budget) || 0) : null,
      timeline: timeline.trim(),
      decisionMaker: dm.trim(),
      advance: canAdvance && advance,
    });
    if (o.ok) close();
  };

  return (
    <form id="f-qualify" onSubmit={submit} className="space-y-4">
      <div className="rounded-xl border border-line bg-surface-2 px-3.5 py-3">
        <div className="flex items-center justify-between text-[12.5px]">
          <span className="font-medium text-ink-2">
            {answered} of 4 answered{answered === 4 && <span className="text-accent"> · ready</span>}
          </span>
          <span className="text-muted">Need · Budget · Timeline · Decision maker</span>
        </div>
        <Meter value={(answered / 4) * 100} className="mt-2" label="Qualification progress" />
      </div>
      <Field label="Need: what problem are they solving?" htmlFor="q-need">
        <Textarea id="q-need" rows={2} className="min-h-[60px]" value={need} onChange={(e) => setNeed(e.target.value)} placeholder="e.g. Replace a manual packing line that limits output" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Budget (₹)" htmlFor="q-budget" hint={Number(budget) > 0 ? `= ${inr(rupees(Number(budget)))}` : "An honest range is fine"}>
          <Input id="q-budget" type="number" min={0} inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </Field>
        <Field label="Timeline" htmlFor="q-time">
          <Input id="q-time" value={timeline} onChange={(e) => setTimeline(e.target.value)} placeholder="When do they need it?" />
        </Field>
      </div>
      <Chips items={TIMELINES} value={timeline} onPick={setTimeline} className="-mt-2" />
      <Field label="Decision maker" htmlFor="q-dm">
        <Input id="q-dm" value={dm} onChange={(e) => setDm(e.target.value)} placeholder="Who signs off?" />
        {people.length > 0 && <Chips items={people} value={dm} onPick={setDm} />}
      </Field>
      {canAdvance && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line px-3.5 py-3 text-[13px]">
          <input type="checkbox" checked={advance} onChange={(e) => setAdvance(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            <span className="font-medium text-ink">Move to {bp.stages.qualified} when all four are answered</span>
            <span className="block text-[12px] text-muted">The {bp.name} blueprint asks for all four before a {bp.vocab.deal.toLowerCase()} counts as qualified.</span>
          </span>
        </label>
      )}
    </form>
  );
}

// ---------------------------------------------------------------- lost

export function LostDialog() {
  const d = useDialog("lost");
  const bp = useBlueprint();
  return (
    <Modal
      open={!!d}
      onClose={close}
      title={`Mark as ${bp.stages.lost.toLowerCase()}`}
      sub={d && <DealLine dealId={d.dealId} />}
      icon={<CircleX />}
      footer={<Footer form="f-lost" label={`Mark ${bp.stages.lost.toLowerCase()}`} variant="danger" />}
    >
      {d && <LostForm key={d.dealId} dealId={d.dealId} />}
    </Modal>
  );
}

function LostForm({ dealId }: { dealId: Id }) {
  const bp = useBlueprint();
  const act = useAct();
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!reason) {
      setError(true);
      return;
    }
    const o = act(moveStage, { dealId, to: "lost", lostReason: reason, note: note.trim() || undefined });
    if (o.ok) close();
  };
  return (
    <form id="f-lost" onSubmit={submit} className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-[12.5px] font-medium text-ink-2">Why was it lost? Reasons feed the win/loss report.</legend>
        <motion.div animate={error ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }} transition={{ duration: 0.36 }} className="grid gap-2 sm:grid-cols-2">
          {bp.lostReasons.map((r) => {
            const on = r === reason;
            return (
              <label
                key={r}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-[13px] transition",
                  on ? "border-danger/40 bg-danger-soft font-medium text-ink" : "border-line hover:border-line-2 hover:bg-surface-2",
                )}
              >
                <input
                  type="radio"
                  name="lost-reason"
                  value={r}
                  checked={on}
                  onChange={() => {
                    setReason(r);
                    setError(false);
                  }}
                  className="size-4 accent-[var(--danger)]"
                />
                {r}
              </label>
            );
          })}
        </motion.div>
        {error && (
          <p className="mt-2 text-[12px] text-danger" role="alert">
            Pick a reason first.
          </p>
        )}
      </fieldset>
      <Field label="What would have won it?" htmlFor="lost-note" optional>
        <Textarea id="lost-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lessons for the next one" />
      </Field>
      <p className="flex items-start gap-2 text-[12px] text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" /> Planned follow-ups are cancelled and the live {bp.vocab.quote.toLowerCase()} is marked declined. A manager can reopen it later.
      </p>
    </form>
  );
}

// ---------------------------------------------------------------- promise

export function PromiseDialog() {
  const d = useDialog("promise");
  return (
    <Modal open={!!d} onClose={close} title="Add a promise" sub={d && <DealLine dealId={d.dealId} />} icon={<Flag />} footer={<Footer form="f-promise" label="Add promise" />}>
      {d && <PromiseForm key={d.dealId} dealId={d.dealId} />}
    </Modal>
  );
}

function PromiseForm({ dealId }: { dealId: Id }) {
  const bp = useBlueprint();
  const now = useNow();
  const act = useAct();
  const [direction, setDirection] = useState<PromiseDirection>("ours");
  const [text, setText] = useState(bp.promises.ours[0] ?? "");
  const [due, setDue] = useState(() => snoozeOptions(now)[2]?.at ?? now);
  const pick = (dir: PromiseDirection) => {
    setDirection(dir);
    if (!text.trim() || [...bp.promises.ours, ...bp.promises.theirs].includes(text)) setText(bp.promises[dir][0] ?? "");
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(addPromise, { dealId, direction, text: text.trim(), dueAt: due });
    if (o.ok) close();
  };
  return (
    <form id="f-promise" onSubmit={submit} className="space-y-4">
      <Segmented
        id="promise-dir"
        value={direction}
        onChange={pick}
        options={[
          { value: "ours", label: "We promise" },
          { value: "theirs", label: `${bp.vocab.account} promises` },
        ]}
      />
      <p className="text-[12.5px] text-muted">
        {direction === "ours"
          ? "Something we owe them. It shows on the owner's Today screen until it is kept."
          : "Something they owe us. We get a nudge on the due date so the thread never goes quiet."}
      </p>
      <Field label="Promise" htmlFor="pr-text">
        <Input id="pr-text" value={text} onChange={(e) => setText(e.target.value)} required />
        <Chips items={bp.promises[direction]} value={text} onPick={setText} />
      </Field>
      <Field label="Due" htmlFor="pr-due">
        <WhenPicker id="pr-due" value={due} onChange={setDue} />
      </Field>
    </form>
  );
}

// ---------------------------------------------------------------- reassign

export function ReassignDialog() {
  const d = useDialog("reassign");
  return (
    <Modal open={!!d} onClose={close} title="Reassign" sub={d && <DealLine dealId={d.dealId} />} icon={<UserRoundCog />} footer={<Footer form="f-reassign" label="Reassign" />}>
      {d && <ReassignForm key={d.dealId} dealId={d.dealId} />}
    </Modal>
  );
}

const REASSIGN_REASONS = ["Workload balance", "Territory change", "Product expertise", "Owner on leave"];

function ReassignForm({ dealId }: { dealId: Id }) {
  const data = useData();
  const act = useAct();
  const deal = dealOf(data, dealId);
  const people = sellers(data);
  const [to, setTo] = useState<Id>(() => people.find((u) => u.id !== deal?.ownerId && u.role === "exec")?.id ?? "");
  const [reason, setReason] = useState(REASSIGN_REASONS[0]);
  if (!deal) return null;
  const load = (id: Id) => {
    const open = data.deals.filter((x) => x.ownerId === id && isOpen(x.stage));
    return { n: open.length, value: open.reduce((s, x) => s + x.value, 0) };
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const o = act(reassign, { dealId, toId: to, reason: reason.trim() });
    if (o.ok) close();
  };
  return (
    <form id="f-reassign" onSubmit={submit} className="space-y-4">
      <fieldset className="space-y-1.5">
        <legend className="mb-2 text-[12.5px] font-medium text-ink-2">New owner</legend>
        {people.map((u) => {
          const l = load(u.id);
          const current = u.id === deal.ownerId;
          const on = u.id === to;
          return (
            <label
              key={u.id}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition",
                current ? "cursor-not-allowed border-dashed border-line opacity-60" : "cursor-pointer",
                on ? "border-accent/40 bg-accent-soft" : !current && "border-line hover:border-line-2 hover:bg-surface-2",
              )}
            >
              <input type="radio" name="owner" value={u.id} checked={on} disabled={current} onChange={() => setTo(u.id)} className="sr-only" />
              <Avatar user={u} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-ink">
                  {u.name} {current && <span className="font-normal text-muted">· current owner</span>}
                </span>
                <span className="block text-[12px] text-muted">
                  {ROLE_LABEL[u.role]} · {l.n} open · {inr(l.value, "compact")}
                </span>
              </span>
              <span className={cn("grid size-5 place-items-center rounded-full border transition", on ? "border-accent bg-accent text-white" : "border-line-2")}>{on && <Check className="size-3" />}</span>
            </label>
          );
        })}
      </fieldset>
      <Field label="Reason" htmlFor="ra-reason" hint="Kept in the thread history with both names.">
        <Input id="ra-reason" value={reason} onChange={(e) => setReason(e.target.value)} required />
        <Chips items={REASSIGN_REASONS} value={reason} onPick={setReason} />
      </Field>
    </form>
  );
}

// ---------------------------------------------------------------- reset demo

export function ResetDialog() {
  const d = useDialog("reset");
  const data = useCrm((s) => s.data);
  const bp = useBlueprint();
  const reset = () => {
    useCrm.getState().reset();
    close();
    useUi.getState().push({ kind: "ok", title: "Demo reset", detail: `Fresh sample data for ${bp.company.name}.`, duration: 4500 });
  };
  const choose = () => {
    close();
    useCrm.setState({ data: null, past: [] });
  };
  return (
    <Modal
      open={!!d}
      onClose={close}
      title="Reset the demo?"
      sub="Start again with fresh sample data."
      icon={<RotateCcw />}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={choose}>
            Pick another industry
          </Button>
          <Button variant="danger" onClick={reset}>
            Reset demo
          </Button>
        </>
      }
    >
      <p className="text-[13.5px] leading-relaxed text-ink-2">
        Everything you changed in this browser is replaced with the original sample workspace for <b className="font-semibold text-ink">{bp.company.name}</b>
        {data ? ` (${data.deals.length} ${bp.vocab.deals.toLowerCase()} now)` : ""}. Nothing is sent anywhere: the demo runs entirely in your browser.
      </p>
    </Modal>
  );
}

// ---------------------------------------------------------------- shortcuts

const SHORTCUTS: { group: string; items: [ReactNode, string][] }[] = [
  {
    group: "Everywhere",
    items: [
      [
        <>
          <Kbd>Ctrl</Kbd> <Kbd>K</Kbd>
        </>,
        "Search and run any command",
      ],
      [<Kbd key="n">N</Kbd>, "New enquiry"],
      [<Kbd key="q">?</Kbd>, "This list"],
      [<Kbd key="e">Esc</Kbd>, "Close a panel or dialog"],
    ],
  },
  {
    group: "Go to (press G, then)",
    items: [
      [<Kbd key="d">D</Kbd>, "Dashboard"],
      [<Kbd key="t">T</Kbd>, "Today"],
      [<Kbd key="e">E</Kbd>, "Enquiries"],
      [<Kbd key="p">P</Kbd>, "Pipeline"],
      [<Kbd key="q">Q</Kbd>, "Quotes"],
      [<Kbd key="a">A</Kbd>, "Approvals"],
      [<Kbd key="c">C</Kbd>, "Customers"],
      [<Kbd key="r">R</Kbd>, "Reports"],
    ],
  },
];

export function ShortcutsDialog() {
  const d = useDialog("shortcuts");
  return (
    <Modal open={!!d} onClose={close} title="Keyboard shortcuts" sub="Work without the mouse." icon={<Keyboard />} size="sm">
      <div className="space-y-4">
        {SHORTCUTS.map((g) => (
          <section key={g.group}>
            <h3 className="mb-1.5 text-[11.5px] font-semibold tracking-wide text-muted uppercase">{g.group}</h3>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {g.items.map(([k, label]) => (
                <li key={label} className="flex items-center justify-between px-3 py-2 text-[13px]">
                  <span className="text-ink-2">{label}</span>
                  <span className="flex items-center gap-1">{k}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
