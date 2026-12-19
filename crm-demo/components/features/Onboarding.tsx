"use client";
/**
 * First visit: "Which industry are you in?" The same core reshapes itself (words, stages, catalogue, sample data),
 * like the Industries section of the website. ?industry=healthcare skips straight to setup (deep link from the site).
 */
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Loader } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { BLUEPRINTS, INDUSTRY_ORDER, isIndustry } from "@/domain/blueprints";
import { STAGE_ORDER } from "@/domain/stages";
import type { IndustryId } from "@/domain/types";
import { cn } from "@/lib/cn";
import { INDUSTRY_ICON } from "@/lib/icons";
import { EASE_OUT, springSoft } from "@/lib/motion";
import { useCrm } from "@/store/crm";
import { Button } from "../ui/Button";

const STEP_MS = 520;
const STEPS = 4;

function Setup({ industry, onDone }: { industry: IndustryId; onDone: () => void }) {
  const bp = BLUEPRINTS[industry];
  const v = bp.vocab;
  const steps = [
    `Setting up the ${v.deal.toLowerCase()} stages: ${STAGE_ORDER.slice(2, 6).map((s) => bp.stages[s]).join(" → ")}`,
    `Adding ${bp.catalog.length} ${v.products.toLowerCase()} with GST and HSN codes`,
    `Creating ${bp.accounts.length} fictional ${v.accounts.toLowerCase()} and their contacts`,
    `Loading 66 ${v.deals.toLowerCase()}, follow-ups, promises and ${v.quotes.toLowerCase()}`,
  ];
  const [done, setDone] = useState(0);
  const finish = useEffectEvent(onDone);
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = Array.from({ length: STEPS }, (_, i) => window.setTimeout(() => setDone(i + 1), calm ? 0 : STEP_MS * (i + 1)));
    const end = window.setTimeout(() => finish(), calm ? 50 : STEP_MS * (STEPS + 1));
    return () => [...timers, end].forEach((t) => window.clearTimeout(t));
  }, [industry]);
  const Icon = INDUSTRY_ICON[industry];
  return (
    <motion.div key="setup" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto w-full max-w-[560px]">
      <div className="rounded-3xl border border-line bg-surface p-7 shadow-pop">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-brand text-on-brand shadow-brand">
            <Icon className="size-6" />
          </span>
          <div>
            <p className="text-[12px] font-medium text-muted">Building your demo workspace</p>
            <p className="display text-[20px] font-semibold">{bp.company.short}</p>
          </div>
        </div>
        <ol className="mt-6 space-y-3">
          {steps.map((s, i) => {
            const state = i < done ? "done" : i === done ? "doing" : "todo";
            return (
              <motion.li key={s} initial={{ opacity: 0, x: -8 }} animate={{ opacity: state === "todo" ? 0.45 : 1, x: 0 }} transition={{ delay: i * 0.05, duration: 0.3, ease: EASE_OUT }} className="flex items-start gap-3 text-[13.5px]">
                <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full", state === "done" ? "bg-brand text-on-brand" : "border border-line-2 text-muted")}>
                  {state === "done" ? <Check className="size-3" strokeWidth={3} /> : state === "doing" ? <Loader className="size-3 animate-spin" /> : null}
                </span>
                <span className={state === "done" ? "text-ink" : "text-muted"}>{s}</span>
              </motion.li>
            );
          })}
        </ol>
        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-surface-3">
          <motion.div className="h-full w-full origin-left rounded-full bg-[var(--viz-1)]" initial={{ scaleX: 0 }} animate={{ scaleX: done / steps.length }} transition={{ duration: 0.4, ease: EASE_OUT }} />
        </div>
        <p className="mt-4 text-[12px] text-muted">Everything is fictional and stays in this browser. Nothing is sent anywhere.</p>
      </div>
    </motion.div>
  );
}

export function Onboarding() {
  const params = useSearchParams();
  const fromLink = params.get("industry");
  const [chosen, setChosen] = useState<IndustryId | null>(isIndustry(fromLink) ? fromLink : null);
  const [hover, setHover] = useState<IndustryId>("manufacturing");
  const setup = useCrm((s) => s.setup);
  const preview = BLUEPRINTS[chosen ?? hover];

  return (
    <div className="canvas relative flex min-h-dvh flex-col overflow-hidden">
      <div className="gridlines opacity-70" />
      <header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-10">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
            <rect width="32" height="32" rx="8" fill="#0E1419" />
            <path d="M16 3.5 27 9.9v12.2L16 28.5 5 22.1V9.9z" fill="none" stroke="#F2F3F0" strokeWidth="2" />
            <path d="M9.5 13.6 16 9.9l6.5 3.7M9.5 18.4l6.5 3.7 6.5-3.7" fill="none" stroke="#D6FF5F" strokeWidth="2" strokeLinecap="round" />
            <circle cx="16" cy="16" r="2.2" fill="#D6FF5F" />
          </svg>
          <span className="display text-[16px] font-semibold">
            ForgeLayer <span className="text-accent">CRM</span>
          </span>
        </div>
        <span className="rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-medium text-muted">Interactive demo</span>
      </header>

      <main className="relative z-10 flex flex-1 items-center px-5 pb-10 sm:px-10">
        <AnimatePresence mode="wait">
          {chosen ? (
            <Setup key={chosen} industry={chosen} onDone={() => setup(chosen)} />
          ) : (
            <motion.div key="pick" exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }} className="mx-auto grid w-full max-w-[1180px] gap-10 lg:grid-cols-[1fr_380px] lg:items-center">
              <div>
                <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="text-[13px] font-semibold tracking-wide text-accent uppercase">
                  One CRM, configured for your business
                </motion.p>
                <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.05 } }} className="display mt-2 text-[34px] leading-[1.08] font-semibold sm:text-[44px]">
                  Which industry should the demo speak?
                </motion.h1>
                <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.1 } }} className="mt-3 max-w-[560px] text-[15px] text-muted">
                  Pick one. The same core reshapes its words, stages, products and sample data. You can switch any time from Settings.
                </motion.p>
                <motion.ul initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04, delayChildren: 0.12 } } }} className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {INDUSTRY_ORDER.map((id) => {
                    const bp = BLUEPRINTS[id];
                    const Icon = INDUSTRY_ICON[id];
                    return (
                      <motion.li key={id} variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: springSoft } }}>
                        <button
                          onClick={() => setChosen(id)}
                          onMouseEnter={() => setHover(id)}
                          onFocus={() => setHover(id)}
                          className={cn(
                            "group relative flex h-full w-full flex-col items-start gap-3 rounded-2xl border bg-surface p-4 text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift",
                            hover === id ? "border-accent/50" : "border-line",
                          )}
                        >
                          <span className={cn("grid size-10 place-items-center rounded-xl transition-colors", hover === id ? "bg-brand text-on-brand" : "bg-surface-3 text-ink-2")}>
                            <Icon className="size-5" />
                          </span>
                          <span>
                            <span className="block text-[14px] font-semibold text-ink">{bp.name}</span>
                            <span className="mt-0.5 block text-[12px] leading-snug text-muted">{bp.company.short}</span>
                          </span>
                          <ArrowRight className="absolute top-4 right-4 size-4 text-faint opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                        </button>
                      </motion.li>
                    );
                  })}
                </motion.ul>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Button variant="primary" size="lg" onClick={() => setChosen(hover)}>
                    Start with {BLUEPRINTS[hover].name} <ArrowRight />
                  </Button>
                  <span className="text-[12.5px] text-muted">Fictional data · runs in your browser · resets any time</span>
                </div>
              </div>

              {/* live preview of the vocabulary */}
              <motion.aside initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.2 } }} className="hidden rounded-3xl border border-line bg-surface p-6 shadow-lift lg:block">
                <p className="text-[12px] font-medium text-muted">Preview</p>
                <AnimatePresence mode="wait">
                  <motion.div key={preview.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
                    <p className="display mt-1 text-[20px] font-semibold">{preview.company.short}</p>
                    <p className="text-[12.5px] text-muted">{preview.company.about}</p>
                    <div className="mt-5 space-y-2">
                      {STAGE_ORDER.slice(0, 7).map((s, i) => (
                        <div key={s} className="flex items-center gap-3">
                          <span className="num grid size-6 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold text-ink-2">{i + 1}</span>
                          <span className="flex-1 text-[13px] text-ink">{preview.stages[s]}</span>
                          {i === 6 && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-on-brand">Goal</span>}
                        </div>
                      ))}
                    </div>
                    <div className="mt-5 flex flex-wrap gap-1.5">
                      {[preview.vocab.enquiry, preview.vocab.deal, preview.vocab.quote, preview.vocab.account].map((w) => (
                        <span key={w} className="rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[12px] text-ink-2">
                          {w}
                        </span>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
