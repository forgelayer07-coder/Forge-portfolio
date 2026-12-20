"use client";
/** Dispatch: pack, invoice and send; then follow each truck checkpoint by checkpoint (simulated GPS). */
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { ArrowLeft, FastForward, MapPin, Navigation, PackageCheck, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, type ReactNode } from "react";
import { advanceShipment } from "@/domain/erp/commands";
import { dispatchQueues, orderView, shipmentView, type PackRow, type ShipmentView } from "@/domain/erp/selectors";
import { fmtDate, fmtTime, relDay } from "@/domain/dates";
import { inr } from "@/domain/money";
import { cn } from "@/lib/cn";
import { useIntent, useNav } from "@/lib/hooks";
import { useBlueprint, useCrm, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { DocChip, OrderTracker, Simulated } from "../../ops/bits";
import { Badge } from "../../ui/Badge";
import { Meter } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card, PageHeader } from "../../ui/Card";
import { OpsGate } from "./common";

export function DispatchView() {
  return (
    <OpsGate>
      <Suspense fallback={null}>
        <DispatchRouter />
      </Suspense>
    </OpsGate>
  );
}

function DispatchRouter() {
  const ship = useSearchParams().get("ship");
  const data = useData();
  const sh = ship ? data.erp!.shipments.find((s) => s.number.toUpperCase() === ship.toUpperCase()) : undefined;
  return sh ? <Journey id={sh.id} /> : <Lanes />;
}

// ---------------------------------------------------------------- lanes

function Lanes() {
  const data = useData();
  const now = useNow();
  const q = useMemo(() => dispatchQueues(data, now), [data, now]);
  return (
    <div>
      <PageHeader title="Dispatch" sub="Packed goods leave with their tax invoice and, above ₹50,000, an e-way bill. Trucks report each checkpoint (simulated)." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Lane title="To pack" count={q.toPack.length} hint="Stock reserved, ready for the packing bench">
          {q.toPack.map((r) => (
            <PackCard key={r.so.id} r={r} />
          ))}
        </Lane>
        <Lane title="Packed" count={q.packed.length} hint="Waiting for accounts to invoice and dispatch">
          {q.packed.map((v) => (
            <ShipCard key={v.sh.id} v={v} />
          ))}
        </Lane>
        <Lane title="On the road" count={q.transit.length} hint="Simulated GPS, checkpoint by checkpoint">
          {q.transit.map((v) => (
            <ShipCard key={v.sh.id} v={v} />
          ))}
        </Lane>
        <Lane title="Delivered" count={q.delivered.length} hint="Latest proofs of delivery">
          {q.delivered.slice(0, 8).map((v) => (
            <ShipCard key={v.sh.id} v={v} />
          ))}
        </Lane>
      </div>
    </div>
  );
}

function Lane({ title, count, hint, children }: { title: string; count: number; hint: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface-2/60 p-2">
      <header className="px-2 pt-1 pb-2">
        <h2 className="flex items-center justify-between text-[13px] font-semibold text-ink">
          {title} <span className="num rounded-full bg-surface px-2 text-[11.5px] font-medium text-muted">{count}</span>
        </h2>
        <p className="text-[11.5px] text-muted">{hint}</p>
      </header>
      <ul className="flex flex-col gap-2">{count === 0 ? <li className="rounded-xl border border-dashed border-line-2 px-3 py-6 text-center text-[12px] text-faint">Nothing here</li> : children}</ul>
    </section>
  );
}

function PackCard({ r }: { r: PackRow }) {
  const run = useIntent();
  return (
    <li className="rounded-xl border border-line bg-surface p-3 shadow-xs">
      <div className="flex items-center gap-2">
        <DocChip number={r.so.number} />
        {!r.complete && <Badge tone="info">Part</Badge>}
      </div>
      <p className="mt-1.5 truncate text-[13px] font-semibold text-ink">{r.account?.name}</p>
      <p className="truncate text-[11.5px] text-muted">
        {r.lines.filter((l) => l.godown).length} lines · promised {fmtDate(r.so.promisedAt)}
      </p>
      <Button size="xs" variant="primary" className="mt-2.5 w-full" onClick={() => run({ type: "pack", soId: r.so.id })}>
        <PackageCheck /> Pack
      </Button>
    </li>
  );
}

function ShipCard({ v }: { v: ShipmentView }) {
  const run = useIntent();
  const { openDoc } = useNav();
  const now = useNow();
  const s = v.sh;
  return (
    <li className={cn("cursor-pointer rounded-xl border bg-surface p-3 shadow-xs transition hover:shadow-lift", v.hold ? "border-danger/40" : "border-line")} onClick={() => openDoc(s.number)}>
      <div className="flex items-center gap-2">
        <DocChip number={s.number} />
        {v.hold && <Badge tone="danger">Credit hold</Badge>}
        {v.interState && s.status !== "packed" && <Badge tone="info">IGST</Badge>}
      </div>
      <p className="mt-1.5 truncate text-[13px] font-semibold text-ink">{v.account?.name}</p>
      <p className="truncate text-[11.5px] text-muted">
        {s.status === "packed" ? `${inr(v.value, "compact")} · packed ${relDay(s.packedAt, now).toLowerCase()}` : s.status === "dispatched" ? `${s.vehicle} · ${v.last?.place ?? "left the works"}` : `Signed by ${s.receivedBy} · ${fmtDate(s.deliveredAt!)}`}
      </p>
      {s.status === "dispatched" && <Meter className="mt-2" value={v.progress * 100} tone="info" label="Journey" />}
      <div className="mt-2.5 flex gap-2" onClick={(e) => e.stopPropagation()}>
        {s.status === "packed" &&
          (v.hold ? (
            <Button size="xs" variant="secondary" className="w-full" onClick={() => run({ type: "release-hold", soId: v.so.id })}>
              Release hold…
            </Button>
          ) : (
            <Button size="xs" variant="primary" className="w-full" onClick={() => run({ type: "dispatch", shipmentId: s.id })}>
              <Truck /> Dispatch
            </Button>
          ))}
        {s.status === "dispatched" && (
          <Link href={`/dispatch/?ship=${encodeURIComponent(s.number)}`} className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-md border border-line-2 bg-surface text-[12px] font-medium text-ink transition hover:bg-surface-2">
            <Navigation className="size-3.5" /> {v.arrived ? "Arrived: confirm" : "Follow the truck"}
          </Link>
        )}
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- the journey

// one gentle road from the works (left) to the customer (right): a cubic Bézier we can sample without the DOM
const P = [
  [130, 250],
  [360, 70],
  [600, 330],
  [830, 120],
] as const;
const at = (t: number) => {
  const u = 1 - t;
  const x = u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0];
  const y = u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1];
  return { x, y };
};
const ROAD = `M${P[0][0]} ${P[0][1]} C${P[1][0]} ${P[1][1]} ${P[2][0]} ${P[2][1]} ${P[3][0]} ${P[3][1]}`;

function Journey({ id }: { id: string }) {
  const data = useData();
  const now = useNow();
  const bp = useBlueprint();
  const run = useIntent();
  const router = useRouter();
  const v = useMemo(() => shipmentView(data, data.erp!.shipments.find((s) => s.id === id)!, now), [data, id, now]);
  const ov = useMemo(() => orderView(data, v.so, now), [data, v.so, now]);
  const cps = v.sh.checkpoints;
  const n = cps.length;
  const t = n > 1 ? Math.max(0, v.reached - 1) / (n - 1) : 0;
  const reduce = useReducedMotion();
  const mv = useMotionValue(t);
  const x = useTransform(mv, (u) => at(u).x);
  const y = useTransform(mv, (u) => at(u).y);
  const angle = useTransform(mv, (u) => {
    const a = at(Math.max(0, u - 0.01));
    const b = at(Math.min(1, u + 0.01));
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  });
  useEffect(() => {
    if (reduce) {
      mv.set(t);
      return;
    }
    const c = animate(mv, t, { duration: 1.4, ease: [0.45, 0, 0.2, 1] });
    return () => c.stop();
  }, [mv, t, reduce]);
  const border = cps.findIndex((c) => c.place.endsWith("border check post"));
  const crossed = border >= 0 && cps[border].at !== null;
  const skip = () => {
    // play the rest of the route: each checkpoint is still its own audited event
    for (let k = v.reached; k < n; k++) {
      const o = useCrm.getState().dispatch(advanceShipment, { shipmentId: v.sh.id });
      if (!o.ok) break;
    }
    useUi.getState().push({ kind: "info", title: "Arrived at the customer (simulated)", detail: "Each checkpoint was recorded in the ledger. Confirm delivery when they sign.", duration: 5000 });
  };

  return (
    <div>
      <PageHeader
        eyebrow={
          <button onClick={() => router.push("/dispatch/")} className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft className="size-3.5" /> Dispatch
          </button>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {v.sh.number} <Simulated />
          </span>
        }
        sub={`${bp.company.short}, ${bp.company.city} → ${v.account?.name}, ${v.account?.city}`}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="relative overflow-hidden">
          <div aria-hidden className="gridlines opacity-60" />
          <svg viewBox="0 0 960 380" className="relative block h-auto w-full" role="img" aria-label={`Route with ${n} checkpoints; ${v.reached} reached`}>
            <defs>
              <linearGradient id="road-done" x1="0" x2="1">
                <stop offset="0" stopColor="var(--info)" stopOpacity="0.9" />
                <stop offset="1" stopColor="var(--info)" stopOpacity="0.6" />
              </linearGradient>
            </defs>
            {/* state line */}
            {border >= 0 && (
              <g>
                <line x1={at(border / (n - 1)).x} y1="10" x2={at(border / (n - 1)).x} y2="370" stroke="var(--line-2)" strokeDasharray="6 6" />
                <text x={at(border / (n - 1)).x + 8} y="28" fontSize="12" fill="var(--muted)">
                  {bp.company.state} | {v.account?.state}
                </text>
              </g>
            )}
            <path d={ROAD} fill="none" stroke="var(--surface-3)" strokeWidth="26" strokeLinecap="round" />
            <path d={ROAD} fill="none" stroke="var(--line-2)" strokeWidth="26" strokeLinecap="round" opacity="0.5" />
            <path d={ROAD} fill="none" stroke="var(--surface)" strokeWidth="2" strokeDasharray="10 12" />
            <motion.path d={ROAD} fill="none" stroke="url(#road-done)" strokeWidth="6" strokeLinecap="round" style={{ pathLength: mv }} />
            {cps.map((c, k) => {
              const p = at(n > 1 ? k / (n - 1) : 0);
              const done = c.at !== null;
              const up = k % 2 === 0;
              return (
                <g key={c.place}>
                  <circle cx={p.x} cy={p.y} r="9" fill={done ? "var(--info)" : "var(--surface)"} stroke={done ? "var(--info)" : "var(--line-2)"} strokeWidth="3" />
                  <text x={p.x} y={up ? p.y - 30 : p.y + 40} textAnchor="middle" fontSize="16" fontWeight="600" fill={done ? "var(--ink)" : "var(--muted)"} paintOrder="stroke" stroke="var(--surface)" strokeWidth="5" strokeLinejoin="round">
                    {c.place}
                  </text>
                  <text x={p.x} y={up ? p.y - 12 : p.y + 58} textAnchor="middle" fontSize="13.5" fill="var(--muted)" paintOrder="stroke" stroke="var(--surface)" strokeWidth="5" strokeLinejoin="round">
                    {done ? `${relDay(c.at!, now)}, ${fmtTime(c.at!)}` : k === n - 1 && v.etaAt ? `ETA ${fmtTime(v.etaAt)}` : ""}
                  </text>
                </g>
              );
            })}
            {/* the truck */}
            <motion.g style={{ x, y, rotate: angle }}>
              <g transform="translate(-22 -13)">
                <rect x="0" y="2" width="30" height="22" rx="3" fill="var(--ink)" />
                <rect x="30" y="8" width="14" height="16" rx="3" fill="var(--brand)" stroke="var(--ink)" strokeWidth="1.5" />
                <rect x="34" y="10" width="7" height="6" rx="1" fill="var(--ink)" opacity="0.7" />
                <circle cx="9" cy="25" r="4" fill="var(--ink)" stroke="var(--surface)" strokeWidth="2" />
                <circle cx="36" cy="25" r="4" fill="var(--ink)" stroke="var(--surface)" strokeWidth="2" />
                <text x="15" y="16" textAnchor="middle" fontSize="7" fontWeight="700" fill="var(--brand)">ORBITEK</text>
              </g>
            </motion.g>
          </svg>
          {crossed && (
            <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="absolute top-3 left-3 rounded-full bg-info-soft px-3 py-1 text-[12px] font-medium text-info">
              Crossed into {v.account?.state}: inter-state supply, so the invoice charges IGST
            </motion.p>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <p className="text-[12px] text-muted">Vehicle</p>
            <p className="font-mono text-[15px] font-semibold text-ink">{v.sh.vehicle}</p>
            <p className="text-[12px] text-muted">Driver {v.sh.driver} · sample plate</p>
            <dl className="mt-3 space-y-1.5 text-[12.5px]">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">E-way bill</dt>
                <dd className="flex items-center gap-1.5 font-mono">{v.sh.ewayBill ?? "Not needed"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Invoice</dt>
                <dd>{v.invoice ? <DocChip number={v.invoice.number} /> : "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Next</dt>
                <dd className="text-right font-medium text-ink">{v.next?.place ?? (v.sh.status === "delivered" ? "Delivered" : "At the customer")}</dd>
              </div>
              {v.etaAt && v.sh.status === "dispatched" && (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">ETA</dt>
                  <dd>{relDay(v.etaAt, now)}, {fmtTime(v.etaAt)}</dd>
                </div>
              )}
            </dl>
            <div className="mt-4 grid gap-2">
              {v.sh.status === "dispatched" && !v.arrived && (
                <>
                  <Button variant="primary" onClick={() => run({ type: "advance-shipment", shipmentId: v.sh.id })}>
                    <Navigation /> Next checkpoint
                  </Button>
                  <Button variant="ghost" onClick={skip}>
                    <FastForward /> Skip to arrival
                  </Button>
                </>
              )}
              {v.sh.status === "dispatched" && v.arrived && (
                <Button variant="primary" onClick={() => run({ type: "deliver", shipmentId: v.sh.id })}>
                  <MapPin /> Confirm delivery
                </Button>
              )}
              {v.sh.status === "delivered" && <p className="rounded-xl bg-accent-soft px-3 py-2 text-[12.5px] text-accent">Delivered and signed by {v.sh.receivedBy}.</p>}
            </div>
          </Card>
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <DocChip number={v.so.number} />
              <span className="text-[12px] text-muted">{v.account?.name}</span>
            </div>
            <OrderTracker steps={ov.steps} variant="vertical" />
          </Card>
        </div>
      </div>
    </div>
  );
}
