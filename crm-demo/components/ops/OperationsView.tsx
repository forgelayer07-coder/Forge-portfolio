"use client";
/**
 * Operations View (UI plan v2 §3): the site model with live data on it, a context panel for what's selected, and the
 * KPI strip. Same data as Workspace, one key apart (V). Every action here is also in Workspace.
 */
import { useReducedMotion } from "motion/react";
import { ArrowRight, Cuboid, Image as ImageIcon, LayoutList, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { dispatchQueues, invoiceRows, opsKpis, opsTasks, poView, qcRows, stockRows, type ZoneId } from "@/domain/erp/selectors";
import { relDay } from "@/domain/dates";
import { inr, num } from "@/domain/money";
import { ROLE_LABEL } from "@/domain/policy";
import { cn } from "@/lib/cn";
import { useIntent } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Meter } from "../ui/Bits";
import { StackLight } from "../views/erp/Overview";
import { DOT, DocChip, StockBar, ZONE_HREF, ZONE_ICON } from "./bits";
import { SitePlan } from "./site/SitePlan";
import { useSiteData } from "./site/useSiteData";
import type { Tier } from "./site/Site3D";

const Site3D = dynamic(() => import("./site/Site3D"), { ssr: false, loading: () => null });

type TierChoice = "auto" | "high" | "standard" | "stills";
const TIER_KEY = "forgelayer-tier";

let probed: Tier | "stills" | null = null;

/** Rendering tier (plan §16): stills on phones, coarse pointers, Save-Data, ≤ 4 GB devices or without WebGL 2. Probed once. */
function detectTier(choice: TierChoice): Tier | "stills" {
  if (choice !== "auto") return choice;
  if (typeof window === "undefined") return "stills";
  if (probed) return probed;
  probed = probe();
  return probed;
}

function probe(): Tier | "stills" {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const small = window.matchMedia("(max-width: 979px)").matches || window.matchMedia("(pointer: coarse)").matches;
  let gl2 = false;
  try {
    gl2 = !!document.createElement("canvas").getContext("webgl2");
  } catch {
    gl2 = false;
  }
  if (small || nav.connection?.saveData || (nav.deviceMemory ?? 8) <= 4 || !gl2) return "stills";
  return (navigator.hardwareConcurrency ?? 8) >= 8 ? "high" : "standard";
}

function readChoice(): TierChoice {
  try {
    const v = localStorage.getItem(TIER_KEY);
    return v === "high" || v === "standard" || v === "stills" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function OperationsView({ zone }: { zone: ZoneId }) {
  const site = useSiteData();
  const reduce = !!useReducedMotion();
  const selection = useUi((s) => s.selection);
  const select = useUi((s) => s.select);
  const [choice, setChoice] = useState<TierChoice>(readChoice);
  const [failed, setFailed] = useState(false);
  const tier = failed ? "stills" : detectTier(choice);
  // the stills stay up until the 3D model has drawn its first frame
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const showPlan = tier === "stills" || readyFor !== tier;
  const selected: ZoneId | null = selection?.kind === "zone" ? (selection.id as ZoneId) : zone === "overview" ? null : zone;
  const focus = selected ?? zone;
  if (!site) return null;
  const pick = (z: ZoneId) => select(selected === z ? null : { kind: "zone", id: z });
  const setTier = (t: TierChoice) => {
    try {
      localStorage.setItem(TIER_KEY, t);
    } catch {
      // private mode: lasts for this visit
    }
    setFailed(false);
    setChoice(t);
  };

  return (
    <div className="relative -mx-3 -mt-5 flex flex-col bg-[var(--site-ground)] sm:-mx-6 lg:-mx-8 lg:block lg:h-[calc(100dvh-64px)] lg:overflow-hidden">
      <div className="relative order-2 h-[46vh] min-h-[320px] overflow-hidden lg:absolute lg:inset-y-0 lg:right-[400px] lg:left-0 lg:h-auto">
        {showPlan && <SitePlan site={site} selected={selected} onSelect={pick} />}
        {tier !== "stills" && (
          <div className="absolute inset-0">
            <Site3D site={site} zone={focus} selected={selected} onSelect={pick} tier={tier} reduce={reduce} onFail={() => setFailed(true)} onReady={() => setReadyFor(tier)} />
          </div>
        )}
      </div>

      {/* header */}
      <div className="relative z-20 order-1 flex flex-wrap items-start gap-2 px-3 pt-3 lg:pointer-events-none lg:absolute lg:top-3 lg:right-[412px] lg:left-3 lg:p-0">
        <div className="pointer-events-auto rounded-2xl border border-line bg-[var(--glass-strong)] px-3.5 py-2.5 shadow-lift backdrop-blur">
          <p className="flex items-center gap-2 text-[11.5px] font-medium tracking-wide text-muted uppercase">
            <Cuboid className="size-3.5" /> Operations View
            <Badge tone={tier === "stills" ? "neutral" : "accent"} className="h-[18px] px-1.5 text-[10.5px] normal-case">
              {tier === "stills" ? "Site plan" : `3D · ${tier}`}
            </Badge>
          </p>
          <p className="display mt-0.5 text-[17px] font-semibold text-ink">{site.zones.find((z) => z.zone === focus)?.title ?? "The whole site"}</p>
        </div>
        <div className="pointer-events-auto ml-auto flex items-center gap-1 rounded-xl border border-line bg-[var(--glass-strong)] p-1 shadow-lift backdrop-blur">
          <Button size="xs" variant="ghost" onClick={() => select(null)} aria-label="Reset view">
            <RotateCcw /> <span className="hidden sm:inline">Whole site</span>
          </Button>
          <Button size="xs" variant={tier === "stills" ? "soft" : "ghost"} onClick={() => setTier(tier === "stills" ? "auto" : "stills")} title="Switch between the 3D model and the site plan">
            {tier === "stills" ? <Cuboid /> : <ImageIcon />} <span className="hidden sm:inline">{tier === "stills" ? "Try 3D" : "Site plan"}</span>
          </Button>
        </div>
      </div>

      <MiniKpis />

      {/* context panel: on the right over the model on desktops, below it on phones */}
      <aside className="relative z-30 order-4 m-3 rounded-2xl border border-line bg-surface shadow-pop lg:absolute lg:top-3 lg:right-3 lg:bottom-3 lg:m-0 lg:w-[388px] lg:overflow-y-auto" aria-label="Selected area">
        <ZonePanel zone={focus} />
      </aside>
    </div>
  );
}

function MiniKpis() {
  const data = useData();
  const now = useNow();
  const k = useMemo(() => opsKpis(data, now), [data, now]);
  const items = [
    { label: "In flight", value: num(k.inFlight), href: "/orders/" },
    { label: "Late", value: num(k.late), href: "/orders/?f=late", tone: k.late ? "text-warn" : "" },
    { label: "Shortages", value: num(k.shortages), href: "/inventory/?f=short", tone: k.shortages ? "text-warn" : "" },
    { label: "Stock", value: inr(k.stockValue, "compact"), href: "/inventory/" },
    { label: "To collect", value: inr(k.toCollect, "compact"), href: "/billing/" },
    { label: "Overdue", value: inr(k.overdue, "compact"), href: "/billing/?f=overdue", tone: k.overdue ? "text-danger" : "" },
  ];
  return (
    <div className="relative z-20 order-3 mx-3 mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:absolute lg:right-[412px] lg:bottom-3 lg:left-3 lg:m-0">
      {items.map((x) => (
        <Link key={x.label} href={x.href} className="rounded-xl border border-line bg-[var(--glass-strong)] px-3 py-2 shadow-lift backdrop-blur transition hover:-translate-y-0.5">
          <span className="block text-[11px] font-medium text-muted">{x.label}</span>
          <span className={cn("display num block text-[16px] font-semibold text-ink", x.tone)}>{x.value}</span>
        </Link>
      ))}
    </div>
  );
}

const TITLE: Record<ZoneId, string> = { overview: "The whole site", receiving: "Receiving dock", stores: "Stores", floor: "Shop floor", quality: "Quality lab", dispatch: "Dispatch bay", road: "On the road", office: "Accounts office" };

function ZonePanel({ zone }: { zone: ZoneId }) {
  const data = useData();
  const now = useNow();
  const run = useIntent();
  const router = useRouter();
  const site = useSiteData()!;
  const Icon = ZONE_ICON[zone];
  const summary = site.zones.find((z) => z.zone === zone);
  const tasks = useMemo(() => opsTasks(data, now).filter((t) => zone === "overview" || t.zone === zone).slice(0, 6), [data, now, zone]);
  const erp = data.erp!;
  const open = () => {
    useUi.getState().setView("work");
    router.push(ZONE_HREF[zone]);
  };

  return (
    <div className="p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-3 text-ink-2 [&_svg]:size-5">
          <Icon />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="display text-[18px] leading-tight font-semibold text-ink">{TITLE[zone]}</h2>
          {summary && (
            <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted">
              <span className={cn("size-2 rounded-full", DOT[summary.tone])} aria-hidden /> {summary.value}
            </p>
          )}
        </div>
        <Button size="xs" variant="secondary" onClick={open}>
          <LayoutList /> Workspace
        </Button>
      </div>

      {tasks.length > 0 && (
        <section className="mt-4">
          <h3 className="mb-1.5 text-[11.5px] font-semibold tracking-wide text-muted uppercase">Needs a hand</h3>
          <ul className="space-y-1.5">
            {tasks.map((t) => (
              <li key={t.id} className="rounded-xl border border-line p-2.5">
                <p className="flex items-start gap-2 text-[12.5px] font-medium text-ink">
                  <span className={cn("mt-1 size-2 shrink-0 rounded-full", DOT[t.tone])} aria-hidden />
                  <span className="min-w-0 flex-1">{t.title}</span>
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2 pl-4">
                  <span className="truncate text-[11px] text-muted">{t.roles.map((r) => ROLE_LABEL[r]).join(" or ")}</span>
                  <Button size="xs" variant={t.tone === "accent" ? "primary" : "secondary"} onClick={() => run(t.action.intent)}>
                    {t.action.label}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-4">
        {zone === "overview" && (
          <ul className="space-y-1">
            {site.zones.map((z) => {
              const ZI = ZONE_ICON[z.zone];
              return (
                <li key={z.zone}>
                  <button onClick={() => useUi.getState().select({ kind: "zone", id: z.zone })} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-surface-2">
                    <ZI className="size-4 text-muted" />
                    <span className="flex-1 text-[13px] font-medium text-ink">{z.title}</span>
                    <span className="text-[12px] text-muted">{z.value}</span>
                    <ArrowRight className="size-3.5 text-faint" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {zone === "floor" && (
          <ul className="space-y-1.5">
            {site.stations.map((s) => (
              <li key={s.name} className="flex items-center gap-2.5 rounded-xl bg-surface-2 px-3 py-2">
                <StackLight state={s.state} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-medium text-ink">{s.name}</span>
                  <span className="block truncate text-[11.5px] text-muted">{s.note ?? "Idle"}</span>
                </span>
                {s.jobs[0] && <DocChip number={s.jobs[0].wo.number} />}
              </li>
            ))}
          </ul>
        )}
        {zone === "stores" && (
          <ul className="space-y-2">
            {stockRows(erp).filter((r) => r.status === "short" || r.status === "low").slice(0, 6).map((r) => (
              <li key={r.item.id} className="rounded-xl border border-line px-3 py-2">
                <p className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="truncate font-medium text-ink">{r.item.name}</span>
                  <Badge tone={r.status === "short" ? "danger" : "warn"}>{r.status}</Badge>
                </p>
                <StockBar className="mt-1.5" free={r.free} reserved={r.reserved} qcHold={r.qcHold} legend={false} />
              </li>
            ))}
          </ul>
        )}
        {zone === "receiving" &&
          erp.purchaseOrders
            .filter((p) => p.status === "open")
            .sort((a, b) => a.expectedAt - b.expectedAt)
            .slice(0, 6)
            .map((p) => {
              const v = poView(data, p, now);
              return (
                <div key={p.id} className="mb-1.5 flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12.5px]">
                  <DocChip number={p.number} />
                  <span className="min-w-0 flex-1 truncate text-ink-2">{v.supplier.name}</span>
                  <span className={cn("text-[11.5px]", v.lateDays ? "text-warn" : "text-muted")}>{relDay(p.expectedAt, now)}</span>
                </div>
              );
            })}
        {zone === "quality" &&
          qcRows(data).pending.map((r) => (
            <div key={r.insp.id} className="mb-1.5 flex items-center gap-2 rounded-xl border border-hold/30 bg-hold-soft/40 px-3 py-2 text-[12.5px]">
              <DocChip number={r.insp.number} />
              <span className="min-w-0 flex-1 truncate">{r.item.name}</span>
            </div>
          ))}
        {(zone === "dispatch" || zone === "road") &&
          (() => {
            const q = dispatchQueues(data, now);
            const list = zone === "dispatch" ? q.packed : q.transit;
            return list.map((v) => (
              <div key={v.sh.id} className="mb-1.5 rounded-xl border border-line px-3 py-2 text-[12.5px]">
                <div className="flex items-center gap-2">
                  <DocChip number={v.sh.number} />
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">{v.account?.city}</span>
                  {v.hold ? <Badge tone="danger">Hold</Badge> : zone === "road" ? <Link href={`/dispatch/?ship=${encodeURIComponent(v.sh.number)}`} className="text-[11.5px] font-medium text-info hover:underline">Follow</Link> : <Badge tone="accent">Ready</Badge>}
                </div>
                {zone === "road" && <Meter className="mt-2" value={v.progress * 100} tone="info" label="Journey" />}
              </div>
            ));
          })()}
        {zone === "office" &&
          invoiceRows(data, now)
            .filter((r) => r.status.key === "overdue")
            .slice(0, 6)
            .map((r) => (
              <div key={r.inv.id} className="mb-1.5 flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12.5px]">
                <DocChip number={r.inv.number} />
                <span className="min-w-0 flex-1 truncate text-ink-2">{r.account?.name}</span>
                <span className="num font-medium text-danger">{inr(r.status.outstanding, "compact")}</span>
              </div>
            ))}
      </section>
      <p className="mt-5 text-[11.5px] text-muted">Grey-box model with live demo data. Everything here can also be done in Workspace (press V).</p>
    </div>
  );
}
