"use client";
/**
 * New enquiry: smart capture from a pasted message, live duplicate detection, and a preview of the assignment rule.
 * The command (createEnquiry) owns validation and assignment; this form only collects and explains.
 */
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { Info, Sparkles, WandSparkles, X, Zap, UserPlus } from "lucide-react";
import { useMemo, useState, type ClipboardEvent, type FormEvent } from "react";
import { parseEnquiry, sampleMessage, type CapturedKey } from "@/domain/capture";
import { assignOwner, createEnquiry } from "@/domain/commands";
import { inr, rupees } from "@/domain/money";
import { ROLE_LABEL } from "@/domain/policy";
import { accountOf, sellers, similarAccounts, userOf } from "@/domain/selectors";
import { isOpen } from "@/domain/stages";
import type { Account, Id } from "@/domain/types";
import { cn } from "@/lib/cn";
import { useAct, useNav } from "@/lib/hooks";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { Avatar, OrgMark } from "../ui/Avatar";
import { Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Field, Input, Select, Textarea } from "../ui/Field";
import { Modal } from "../ui/Overlay";
import { Chips, Footer, close, useDialog } from "./dialogs";

export function EnquiryDialog() {
  const d = useDialog("enquiry");
  const v = useBlueprint().vocab;
  return (
    <Modal
      open={!!d}
      onClose={close}
      size="lg"
      title={`New ${v.enquiry.toLowerCase()}`}
      sub="Paste a message to fill it in, or type. It takes under a minute."
      icon={<UserPlus />}
      footer={<Footer form="f-enquiry" label={`Create ${v.enquiry.toLowerCase()}`} />}
    >
      {d && <EnquiryForm key={d.accountId ?? "new"} presetAccountId={d.accountId ?? null} />}
    </Modal>
  );
}

interface FormState {
  accountId: Id | null;
  accountName: string;
  kind: "company" | "person";
  segment: string;
  city: string;
  state: string;
  contactName: string;
  contactTitle: string;
  phone: string;
  email: string;
  title: string;
  requirement: string;
  source: string;
  estimate: string;
  ownerId: Id | "auto";
}
type Key = keyof FormState;

function fromAccount(a: Account): Partial<FormState> {
  return { accountId: a.id, accountName: a.name, kind: a.kind, segment: a.segment, city: a.city, state: a.state };
}

function EnquiryForm({ presetAccountId }: { presetAccountId: Id | null }) {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const act = useAct();
  const { openDeal } = useNav();
  const v = bp.vocab;
  const personFirst = data.accounts.filter((a) => a.kind === "person").length > data.accounts.length / 2;

  const [form, setForm] = useState<FormState>(() => {
    const preset = presetAccountId ? accountOf(data, presetAccountId) : undefined;
    return {
      accountId: null, accountName: "", kind: personFirst ? "person" : "company", segment: "", city: "", state: "",
      contactName: "", contactTitle: "", phone: "", email: "", title: "", requirement: "", source: bp.sources[0], estimate: "", ownerId: "auto",
      ...(preset ? fromAccount(preset) : {}),
    };
  });
  const [paste, setPaste] = useState("");
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [flash, setFlash] = useState<{ keys: Set<Key>; n: number }>({ keys: new Set(), n: 0 });
  const [dismissed, setDismissed] = useState<Set<Id>>(new Set());
  const [samples, setSamples] = useState(0);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [scope, animate] = useAnimate<HTMLFormElement>();
  const reduce = useReducedMotion();

  const set = (k: Key) => (e: { target: { value: string } }) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [k]: value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const fl = (k: Key) => (flash.keys.has(k) ? (flash.n % 2 ? "flash-a" : "flash-b") : "");

  const dups = useMemo(
    () => (form.accountId ? [] : similarAccounts(data, form.accountName, form.email).filter((x) => !dismissed.has(x.account.id))),
    [data, form.accountId, form.accountName, form.email, dismissed],
  );
  const chosen = form.accountId ? accountOf(data, form.accountId) : undefined;
  const contacts = chosen ? data.contacts.filter((c) => c.accountId === chosen.id) : [];
  const preview = assignOwner(data, actor, chosen, form.ownerId, v.deals);
  const previewUser = userOf(data, preview.ownerId);

  const fill = (text: string) => {
    const { fields, filled } = parseEnquiry(text, bp, data);
    if (!filled.length) {
      setNote({ text: "Couldn't find details in that text. Type them below.", ok: false });
      return;
    }
    const keys = new Set<Key>(filled.map((k: CapturedKey) => k as Key));
    const next: Partial<FormState> = {
      accountId: null,
      ...(fields.accountName ? { accountName: fields.accountName } : {}),
      ...(fields.kind ? { kind: fields.kind } : {}),
      ...(fields.contactName ? { contactName: fields.contactName } : {}),
      ...(fields.contactTitle ? { contactTitle: fields.contactTitle } : {}),
      ...(fields.phone ? { phone: fields.phone } : {}),
      ...(fields.email ? { email: fields.email } : {}),
      ...(fields.title ? { title: fields.title } : {}),
      ...(fields.requirement ? { requirement: fields.requirement } : {}),
      ...(fields.source ? { source: fields.source } : {}),
      ...(fields.estimate ? { estimate: String(Math.round(fields.estimate / 100)) } : {}),
    };
    if (fields.city) {
      next.city = fields.city;
      next.state = data.accounts.find((a) => a.city === fields.city)?.state ?? bp.company.state;
      keys.add("state");
    }
    setForm((f) => ({ ...f, ...next }));
    setDismissed(new Set());
    setErrors({});
    setFlash((x) => ({ keys, n: x.n + 1 }));
    setNote({ text: `Filled ${filled.length} fields from the message. Check them, then create.`, ok: true });
  };
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData("text");
    if (!text.trim()) return;
    e.preventDefault();
    setPaste(text);
    fill(text);
  };
  const trySample = () => {
    const text = sampleMessage(bp, data, samples);
    setSamples((n) => n + 1);
    setPaste(text);
    fill(text);
  };
  const pickExisting = (a: Account) => {
    setForm((f) => ({ ...f, ...fromAccount(a) }));
    setFlash((x) => ({ keys: new Set<Key>(["accountName"]), n: x.n + 1 }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const missing: Partial<Record<Key, string>> = {};
    if (!form.accountId && !form.accountName.trim()) missing.accountName = `Add the ${v.account.toLowerCase()}`;
    if (!form.contactName.trim()) missing.contactName = "Who enquired?";
    if (!form.title.trim()) missing.title = "A few words on what they want";
    if (Object.keys(missing).length) {
      setErrors(missing);
      if (!reduce && scope.current) animate(scope.current, { x: [0, -6, 6, -4, 4, 0] }, { duration: 0.36 });
      return;
    }
    const o = act(createEnquiry, {
      accountId: form.accountId, accountName: form.accountName, kind: form.kind, segment: form.segment, city: form.city, state: form.state,
      contactName: form.contactName, contactTitle: form.contactTitle, phone: form.phone, email: form.email, title: form.title,
      requirement: form.requirement, source: form.source, estimate: rupees(Number(form.estimate) || 0), ownerId: form.ownerId,
    });
    if (o.ok) {
      close();
      if (o.done.id) openDeal(o.done.id);
    }
  };

  return (
    <form ref={scope} id="f-enquiry" onSubmit={submit} className="space-y-4">
      {/* smart capture */}
      {!presetAccountId && (
        <div className="relative overflow-hidden rounded-2xl border border-accent/25 bg-[linear-gradient(135deg,color-mix(in_oklab,var(--brand)_16%,var(--surface)),var(--surface)_60%)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              <span className="grid size-6 place-items-center rounded-md bg-ink text-brand">
                <WandSparkles className="size-3.5" />
              </span>
              Smart capture
            </p>
            <button type="button" onClick={trySample} className="text-[12.5px] font-medium text-accent hover:underline">
              {samples ? "Try another sample" : "Try a sample message"}
            </button>
          </div>
          <Textarea
            aria-label="Paste a message"
            className="mt-2.5 min-h-[64px] bg-surface/90 font-mono text-[12.5px]"
            rows={3}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            onPaste={onPaste}
            placeholder="Paste a WhatsApp message, an email or call notes. The fields below fill themselves."
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <AnimatePresence mode="wait">
              {note ? (
                <motion.p key={note.text} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn("text-[12px]", note.ok ? "text-accent" : "text-warn")}>
                  {note.text}
                </motion.p>
              ) : (
                <motion.p key="hint" className="text-[12px] text-muted">
                  Runs in your browser. Nothing is sent anywhere.
                </motion.p>
              )}
            </AnimatePresence>
            <Button size="sm" variant="ink" onClick={() => fill(paste)} disabled={!paste.trim()}>
              <Sparkles /> Fill the form
            </Button>
          </div>
        </div>
      )}

      {/* account */}
      <div>
        {chosen ? (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={cn("flex items-center gap-3 rounded-xl border border-accent/30 bg-accent-soft/50 px-3 py-2.5", fl("accountName"))}>
            <OrgMark name={chosen.name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold text-ink">{chosen.name}</p>
              <p className="text-[12px] text-muted">
                Existing {v.account.toLowerCase()} · {chosen.city} · managed by {userOf(data, chosen.ownerId)?.first}
              </p>
            </div>
            {!presetAccountId && (
              <Button size="xs" variant="ghost" onClick={() => setForm((f) => ({ ...f, accountId: null }))}>
                <X /> Change
              </Button>
            )}
          </motion.div>
        ) : (
          <Field label={v.account} htmlFor="en-account" error={errors.accountName}>
            <div className="flex gap-2">
              <Input id="en-account" className={cn("flex-1", fl("accountName"))} value={form.accountName} onChange={set("accountName")} aria-invalid={!!errors.accountName} placeholder={form.kind === "person" ? "Full name" : "Company name"} autoComplete="off" />
              <Segmented
                id="en-kind"
                value={form.kind}
                onChange={(k) => setForm((f) => ({ ...f, kind: k }))}
                options={[
                  { value: "company", label: "Company" },
                  { value: "person", label: "Person" },
                ]}
                className="shrink-0 self-center"
              />
            </div>
          </Field>
        )}
        <AnimatePresence initial={false}>
          {dups.length > 0 && (
            <motion.div key="dups" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="mt-2 rounded-xl border border-warn/35 bg-warn-soft/60 p-2.5">
                <p className="flex items-center gap-1.5 px-0.5 text-[12.5px] font-medium text-warn">
                  <Info className="size-3.5" /> Looks like {dups.length === 1 ? `an existing ${v.account.toLowerCase()}` : `one of these ${v.accounts.toLowerCase()}`}. Use it to keep one history.
                </p>
                <ul className="mt-2 space-y-1.5">
                  {dups.map(({ account, why }) => {
                    const open = data.deals.filter((x) => x.accountId === account.id && isOpen(x.stage)).length;
                    return (
                      <li key={account.id} className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-2">
                        <OrgMark name={account.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold text-ink">{account.name}</p>
                          <p className="truncate text-[11.5px] text-muted">
                            {account.city} · {why} · {open} open
                          </p>
                        </div>
                        <Button size="xs" variant="primary" onClick={() => pickExisting(account)}>
                          Use existing
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" onClick={() => setDismissed(new Set([...dismissed, ...dups.map((x) => x.account.id)]))} className="mt-1.5 px-0.5 text-[12px] text-muted hover:text-ink">
                  No, it&apos;s a new {v.account.toLowerCase()}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact person" htmlFor="en-contact" error={errors.contactName}>
          <Input id="en-contact" className={fl("contactName")} value={form.contactName} onChange={set("contactName")} aria-invalid={!!errors.contactName} autoComplete="off" />
          {contacts.length > 0 && (
            <Chips
              items={contacts.map((c) => c.name)}
              value={form.contactName}
              onPick={(n) => {
                const c = contacts.find((x) => x.name === n)!;
                setForm((f) => ({ ...f, contactName: c.name, contactTitle: c.title, phone: c.phone, email: c.email }));
              }}
            />
          )}
        </Field>
        <Field label="Role" htmlFor="en-title" optional>
          <Input id="en-title" className={fl("contactTitle")} value={form.contactTitle} onChange={set("contactTitle")} list="en-titles" placeholder={form.kind === "person" ? bp.personTitle : bp.contactTitles[0]} />
          <datalist id="en-titles">
            {bp.contactTitles.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="Phone" htmlFor="en-phone" optional>
          <Input id="en-phone" className={fl("phone")} value={form.phone} onChange={set("phone")} inputMode="tel" />
        </Field>
        <Field label="Email" htmlFor="en-email" optional>
          <Input id="en-email" className={fl("email")} value={form.email} onChange={set("email")} type="email" />
        </Field>
      </div>

      <Field label="What do they want?" htmlFor="en-what" error={errors.title}>
        <Input id="en-what" className={fl("title")} value={form.title} onChange={set("title")} aria-invalid={!!errors.title} placeholder={`e.g. ${bp.deals[0].title}`} />
      </Field>
      <Field label="Requirement" htmlFor="en-req" optional hint={`Write lines as “2 × item” and the first ${v.quote.toLowerCase()} fills itself.`}>
        <Textarea id="en-req" className={fl("requirement")} rows={2} value={form.requirement} onChange={set("requirement")} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Source" htmlFor="en-source">
          <Select id="en-source" className={fl("source")} value={form.source} onChange={set("source")}>
            {bp.sources.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="Estimated value (₹)" htmlFor="en-value" optional hint={Number(form.estimate) > 0 ? `= ${inr(rupees(Number(form.estimate)))}` : undefined}>
          <Input id="en-value" className={fl("estimate")} type="number" min={0} inputMode="numeric" value={form.estimate} onChange={set("estimate")} />
        </Field>
      </div>

      {!chosen && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Segment" htmlFor="en-seg" optional>
            <Input id="en-seg" value={form.segment} onChange={set("segment")} list="en-segs" />
            <datalist id="en-segs">
              {[...new Set(data.accounts.map((a) => a.segment))].map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field label="City" htmlFor="en-city" optional>
            <Input id="en-city" className={fl("city")} value={form.city} onChange={set("city")} placeholder={bp.company.city} />
          </Field>
          <Field label="State" htmlFor="en-state" optional hint="Decides CGST + SGST or IGST">
            <Input id="en-state" className={fl("state")} value={form.state} onChange={set("state")} placeholder={bp.company.state} />
          </Field>
        </div>
      )}

      <div className="rounded-xl border border-line bg-surface-2 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="en-owner" className="text-[12.5px] font-medium text-ink-2">
            Assign to
          </label>
          <Select id="en-owner" className="h-8 w-auto min-w-[190px] text-[13px]" value={form.ownerId} onChange={set("ownerId")}>
            <option value="auto">Automatic (rule)</option>
            {sellers(data).map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} · {ROLE_LABEL[u.role]}
              </option>
            ))}
          </Select>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={preview.ownerId + preview.reason}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="mt-2.5 flex items-center gap-2 text-[12.5px] text-ink-2"
          >
            {form.ownerId === "auto" && <Zap className="size-3.5 shrink-0 text-violet" />}
            {previewUser && <Avatar user={previewUser} size="xs" />}
            <span>
              <b className="font-semibold text-ink">{previewUser?.first}</b> · {preview.reason}
            </span>
          </motion.p>
        </AnimatePresence>
        <p className="mt-1.5 text-[11.5px] text-muted">A first-response call is planned for the owner within 2 hours.</p>
      </div>
    </form>
  );
}
