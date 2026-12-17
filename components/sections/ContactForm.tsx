"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ENQUIRY_INDUSTRIES, ENQUIRY_LIMITS, PHONE_RE } from "@/content/contact";
import { site, waLink } from "@/content/site";

type Field = "name" | "company" | "phone" | "industry" | "message";
type Values = Record<Field, string>;
type Status = { kind: "idle" } | { kind: "sending" } | { kind: "ok" } | { kind: "invalid"; count: number } | { kind: "error" };

const FIELDS: Field[] = ["name", "company", "phone", "industry", "message"];
const EMPTY: Values = { name: "", company: "", phone: "", industry: "", message: "" };

/** Same rules as the Pages Function (functions/api/enquiry.ts). */
function check(f: Field, v: string): string {
  const t = v.trim();
  switch (f) {
    case "name":
      return t.length >= ENQUIRY_LIMITS.name[0] && t.length <= ENQUIRY_LIMITS.name[1] ? "" : "Please enter your name.";
    case "company":
      return t.length >= ENQUIRY_LIMITS.company[0] && t.length <= ENQUIRY_LIMITS.company[1] ? "" : "Please enter your company name.";
    case "phone":
      return PHONE_RE.test(v.replace(/[\s-]/g, "")) ? "" : "Enter a 10-digit Indian mobile number.";
    case "industry":
      return ENQUIRY_INDUSTRIES.includes(v) ? "" : "Choose the closest industry.";
    case "message":
      return t.length >= ENQUIRY_LIMITS.message[0] && t.length <= ENQUIRY_LIMITS.message[1] ? "" : "Tell us a little more (at least 10 characters).";
  }
}

export function ContactForm() {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [tried, setTried] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const formRef = useRef<HTMLFormElement>(null);

  const update = (f: Field, v: string) => {
    setValues((s) => ({ ...s, [f]: v }));
    if (tried) setErrors((e) => ({ ...e, [f]: check(f, v) }));
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.kind === "sending") return;
    setTried(true);
    const next: Partial<Record<Field, string>> = {};
    FIELDS.forEach((f) => {
      const msg = check(f, values[f]);
      if (msg) next[f] = msg;
    });
    setErrors(next);
    const bad = FIELDS.filter((f) => next[f]);
    if (bad.length) {
      setStatus({ kind: "invalid", count: bad.length });
      formRef.current?.querySelector<HTMLElement>(`[name="${bad[0]}"]`)?.focus();
      return;
    }
    const website = (formRef.current?.elements.namedItem("website") as HTMLInputElement | null)?.value ?? "";
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("/api/enquiry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...values, website, page: location.pathname }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (!res.ok || !data?.ok) throw new Error(String(res.status));
      setStatus({ kind: "ok" });
      setValues(EMPTY);
      setTried(false);
      setErrors({});
    } catch {
      setStatus({ kind: "error" });
    }
  }

  const fieldProps = (f: Field) => ({
    id: `f-${f}`,
    name: f,
    value: values[f],
    required: true,
    "aria-invalid": errors[f] ? true : undefined,
    "aria-describedby": `e-${f}`,
    onBlur: () => tried && setErrors((e) => ({ ...e, [f]: check(f, values[f]) })),
  });
  const err = (f: Field) => (
    <p className="err" id={`e-${f}`}>
      {errors[f] ?? ""}
    </p>
  );
  const sending = status.kind === "sending";

  return (
    <form ref={formRef} className="enquiry" noValidate data-reveal="right" onSubmit={onSubmit} aria-busy={sending}>
      <h3>Send an enquiry</h3>
      <p className="form-sub">We reply within one working day.</p>
      <div className="field">
        <label htmlFor="f-name">Your name</label>
        <input {...fieldProps("name")} autoComplete="name" onChange={(e) => update("name", e.target.value)} />
        {err("name")}
      </div>
      <div className="field-2">
        <div className="field">
          <label htmlFor="f-company">Company</label>
          <input {...fieldProps("company")} autoComplete="organization" onChange={(e) => update("company", e.target.value)} />
          {err("company")}
        </div>
        <div className="field">
          <label htmlFor="f-phone">Phone</label>
          <input {...fieldProps("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile" onChange={(e) => update("phone", e.target.value)} />
          {err("phone")}
        </div>
      </div>
      <div className="field">
        <label htmlFor="f-industry">Industry</label>
        <select {...fieldProps("industry")} onChange={(e) => update("industry", e.target.value)}>
          <option value="">Choose one</option>
          {ENQUIRY_INDUSTRIES.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        {err("industry")}
      </div>
      <div className="field">
        <label htmlFor="f-message">What slows you down?</label>
        <textarea {...fieldProps("message")} rows={4} placeholder="For example: we track orders in Excel and never know what’s pending." onChange={(e) => update("message", e.target.value)} />
        {err("message")}
      </div>
      <div className="hp" aria-hidden="true">
        <label htmlFor="f-website">Leave this empty</label>
        <input id="f-website" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <button className="btn btn-signal btn-block mag" type="submit" disabled={sending}>
        {sending ? "Sending…" : "Send enquiry"}
      </button>
      <p className="consent">
        We use these details only to reply to you. See our <Link href="/privacy/">privacy policy</Link>.
      </p>
      <div className={`form-status${status.kind === "ok" ? " ok" : status.kind === "invalid" || status.kind === "error" ? " bad" : ""}`} role="status" aria-live="polite">
        {status.kind === "ok" && (
          <>
            <b>Thanks, we’ve got it.</b> We’ll reply within one working day.
          </>
        )}
        {status.kind === "invalid" && (
          <>
            <b>Check {status.count === 1 ? "one field" : `${status.count} fields`}.</b> The highlighted {status.count === 1 ? "field needs" : "fields need"} attention.
          </>
        )}
        {status.kind === "error" && (
          <>
            <b>We couldn’t send that just now.</b> Your message is still here. Please try again, or reach us on{" "}
            <a href={waLink()} target="_blank" rel="noopener">
              WhatsApp
            </a>{" "}
            or at <a href={`mailto:${site.email}`}>{site.email}</a>.
          </>
        )}
      </div>
    </form>
  );
}
