"use client";
/**
 * The site as an isometric architectural model (the "stills" tier: phones, low-end devices, reduced data, no WebGL).
 * Drawn from the same layout and data as the 3D view. Text lives in HTML labels over the drawing, never in the drawing.
 */
import { motion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import type { StationView, ZoneId } from "@/domain/erp/selectors";
import { cn } from "@/lib/cn";
import { DOT, ZONE_ICON } from "../bits";
import { iso, type Block } from "./layout";
import type { SiteData } from "./useSiteData";

type Pt = { x: number; y: number };
const pts = (ps: Pt[]) => ps.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
const K = 7; // metres → screen units

const P = (x: number, y: number, z = 0) => {
  const p = iso(x, y, z);
  return { x: p.x * K, y: p.y * K };
};

/** The three visible faces of a box (top, west face, south face) */
function boxFaces(x: number, y: number, w: number, d: number, h: number, z0 = 0) {
  const x1 = x + w;
  const y1 = y + d;
  return {
    top: pts([P(x, y, z0 + h), P(x1, y, z0 + h), P(x1, y1, z0 + h), P(x, y1, z0 + h)]),
    west: pts([P(x, y, z0), P(x, y1, z0), P(x, y1, z0 + h), P(x, y, z0 + h)]),
    south: pts([P(x, y, z0), P(x1, y, z0), P(x1, y, z0 + h), P(x, y, z0 + h)]),
  };
}

function Box({ x, y, w, d, h, z0 = 0, top = "var(--site-top)", west = "var(--site-left)", south = "var(--site-right)", stroke = "var(--site-line)" }: { x: number; y: number; w: number; d: number; h: number; z0?: number; top?: string; west?: string; south?: string; stroke?: string }) {
  const f = boxFaces(x, y, w, d, h, z0);
  return (
    <g strokeLinejoin="round" stroke={stroke} strokeWidth="0.8">
      <polygon points={f.west} fill={west} />
      <polygon points={f.south} fill={south} />
      <polygon points={f.top} fill={top} />
    </g>
  );
}

const LIGHT: Record<StationView["state"], string> = { running: "var(--viz-1)", attention: "var(--warn)", idle: "var(--line-2)" };

function Machine({ x, y, state }: { x: number; y: number; state: StationView["state"] }) {
  const top = P(x + 1.5, y + 1.5, 3.1);
  const lamp = P(x + 1.5, y + 1.5, 4.6);
  return (
    <g>
      <Box x={x} y={y} w={3} d={3} h={2.4} top={state === "running" ? "color-mix(in oklab, var(--brand) 55%, var(--site-top))" : state === "attention" ? "color-mix(in oklab, var(--warn) 25%, var(--site-top))" : "var(--site-top)"} />
      <line x1={top.x} y1={top.y} x2={lamp.x} y2={lamp.y} stroke="var(--site-line)" strokeWidth="1.2" />
      <circle cx={lamp.x} cy={lamp.y} r="3.2" fill={LIGHT[state]} stroke="var(--site-top)" strokeWidth="1" />
      {state !== "idle" && (
        <motion.circle cx={lamp.x} cy={lamp.y} r="3.2" fill="none" stroke={LIGHT[state]} strokeWidth="1.5" animate={{ r: [3.2, 9], opacity: [0.7, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }} />
      )}
    </g>
  );
}

function Truck({ x, y, hold, faded }: { x: number; y: number; hold?: boolean; faded?: boolean }) {
  return (
    <g opacity={faded ? 0.85 : 1}>
      <Box x={x} y={y} w={6.5} d={2.6} h={3} top="var(--site-truck)" west="var(--site-truck)" south="var(--site-truck)" stroke="rgb(0 0 0 / .25)" />
      <Box x={x + 6.5} y={y + 0.15} w={2} d={2.3} h={2.4} top="var(--brand)" west="color-mix(in oklab, var(--brand) 80%, black)" south="color-mix(in oklab, var(--brand) 65%, black)" stroke="rgb(0 0 0 / .2)" />
      {hold && <circle cx={P(x + 3, y + 1.3, 4.3).x} cy={P(x + 3, y + 1.3, 4.3).y} r="3.6" fill="var(--danger)" stroke="var(--site-top)" strokeWidth="1" />}
    </g>
  );
}

/** A point at fraction t along the road polyline */
function along(road: [number, number][], t: number): [number, number] {
  const seg = road.slice(1).map((p, i) => Math.hypot(p[0] - road[i][0], p[1] - road[i][1]));
  let left = Math.max(0, Math.min(1, t)) * seg.reduce((s, x) => s + x, 0);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i]) {
      const f = left / seg[i];
      return [road[i][0] + (road[i + 1][0] - road[i][0]) * f, road[i][1] + (road[i + 1][1] - road[i][1]) * f];
    }
    left -= seg[i];
  }
  return road[road.length - 1];
}

export interface SitePlanProps {
  site: SiteData;
  selected: ZoneId | null;
  onSelect: (z: ZoneId) => void;
  className?: string;
}

export function SitePlan({ site, selected, onSelect, className }: SitePlanProps) {
  const L = site.layout;
  // drawing bounds, so the plant fills the frame at any size
  const box = useMemo(() => {
    const corners = [P(0, 0), P(L.ground.w, 0), P(L.ground.w, L.ground.d), P(0, L.ground.d), P(L.road[L.road.length - 1][0], L.road[L.road.length - 1][1]), P(0, L.ground.d, 14)];
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const pad = 18;
    return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 };
  }, [L]);
  const pct = (p: Pt) => ({ left: `${((p.x - box.x) / box.w) * 100}%`, top: `${((p.y - box.y) / box.h) * 100}%` });
  const ratio = box.w / box.h;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // on a phone the plan is wider than the screen: start centred on the plant
    const el = scroller.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [ratio]);
  // back to front, so nearer blocks paint over farther ones
  const blocks = [...L.blocks].sort((a, b) => b.x + b.y + (b.w + b.d) / 2 - (a.x + a.y + (a.w + a.d) / 2));
  const stationState = (name: string) => site.stations.find((s) => s.name === name)?.state ?? "idle";

  const contents = (b: Block) => {
    if (b.zone === "floor") return L.stations.map((s) => <Machine key={s.name} x={s.x - 1.5} y={s.y - 1.5} state={stationState(s.name)} />);
    if (b.zone === "stores") {
      const perRow = Math.ceil(Math.max(1, site.bins.length) / L.racks.length);
      return [...L.racks].reverse().map((r, ri) => {
        const row = L.racks.length - 1 - ri;
        const bins = site.bins.slice(row * perRow, row * perRow + perRow);
        const bw = r.w / Math.max(perRow, 1);
        return (
          <g key={row}>
            <Box x={r.x} y={r.y} w={r.w} d={r.d} h={0.3} top="var(--site-line)" west="var(--site-line)" south="var(--site-line)" stroke="none" />
            {[...bins].reverse().map((bin, k) => {
              const i = bins.length - 1 - k;
              const h = 0.5 + bin.fill * 3.4;
              const color = bin.status === "short" ? "var(--danger)" : bin.status === "low" ? "var(--warn)" : "var(--site-stock)";
              return <Box key={bin.code} x={r.x + i * bw + 0.3} y={r.y + 0.2} w={bw - 0.6} d={r.d - 0.4} h={h} z0={0.3} top={`color-mix(in oklab, ${color} 55%, var(--site-top))`} west={`color-mix(in oklab, ${color} 70%, var(--site-left))`} south={color} />;
            })}
          </g>
        );
      });
    }
    return null;
  };

  return (
    <div ref={scroller} className={cn("flex h-full w-full overflow-x-auto overflow-y-hidden [container-type:size]", className)}>
      {/* exactly the drawing's proportions, so labels (placed in %) sit on their buildings; at least 640 px wide, panning on phones */}
      <div className="relative m-auto shrink-0" style={{ width: `min(max(100cqw, 640px), calc(100cqh * ${ratio.toFixed(4)}))`, aspectRatio: `${ratio.toFixed(4)}` }}>
      <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Site model of the plant: receiving, stores, shop floor, quality, dispatch and office">
        {/* ground and grid */}
        <polygon points={pts([P(0, 0), P(L.ground.w, 0), P(L.ground.w, L.ground.d), P(0, L.ground.d)])} fill="var(--site-ground)" stroke="var(--site-line)" strokeWidth="1" />
        {Array.from({ length: Math.floor(L.ground.w / 10) - 1 }, (_, i) => (i + 1) * 10).map((x) => {
          const a = P(x, 0);
          const b = P(x, L.ground.d);
          return <line key={`gx${x}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--site-grid)" />;
        })}
        {Array.from({ length: Math.floor(L.ground.d / 10) - 1 }, (_, i) => (i + 1) * 10).map((y) => {
          const a = P(0, y);
          const b = P(L.ground.w, y);
          return <line key={`gy${y}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--site-grid)" />;
        })}
        {/* internal road and the road out of the gate */}
        <polyline points={pts([P(4, 10), P(116, 10)])} fill="none" stroke="var(--site-road)" strokeWidth={6 * K * 0.9} strokeLinecap="round" opacity="0.9" />
        <polyline points={pts([P(92, 10), P(92, 66)])} fill="none" stroke="var(--site-road)" strokeWidth={5 * K * 0.9} strokeLinecap="round" opacity="0.9" />
        <polyline points={pts(L.road.map(([x, y]) => P(x, y)))} fill="none" stroke="var(--site-road)" strokeWidth={6 * K * 0.9} strokeLinecap="round" strokeLinejoin="round" />
        <polyline points={pts(L.road.map(([x, y]) => P(x, y)))} fill="none" stroke="var(--site-top)" strokeWidth="1.4" strokeDasharray="8 10" opacity="0.8" />
        {/* trees at the edges */}
        {L.trees.map(([x, y], i) => {
          const c = P(x, y, 2.2);
          return <ellipse key={i} cx={c.x} cy={c.y} rx="11" ry="8" fill="var(--site-tree)" stroke="var(--site-line)" strokeWidth="0.6" />;
        })}
        {/* buildings with what's inside them */}
        {blocks.map((b) => {
          const on = selected === b.zone;
          return (
            <g key={b.zone} onClick={() => onSelect(b.zone)} className="cursor-pointer" style={{ outline: "none" }}>
              {b.open ? (
                <>
                  <Box x={b.x} y={b.y} w={b.w} d={b.d} h={0.25} top={on ? "color-mix(in oklab, var(--brand) 22%, var(--site-floor))" : "var(--site-floor)"} />
                  {/* far walls */}
                  <Box x={b.x} y={b.y + b.d - 0.5} w={b.w} d={0.5} h={b.h} />
                  <Box x={b.x + b.w - 0.5} y={b.y} w={0.5} d={b.d} h={b.h} />
                  {contents(b)}
                  {/* near walls */}
                  <Box x={b.x} y={b.y} w={0.5} d={b.d} h={b.h} />
                  <Box x={b.x} y={b.y} w={b.w} d={0.5} h={b.h} />
                </>
              ) : (
                <Box x={b.x} y={b.y} w={b.w} d={b.d} h={b.h} top={on ? "color-mix(in oklab, var(--brand) 40%, var(--site-top))" : "var(--site-top)"} />
              )}
            </g>
          );
        })}
        {/* vehicles */}
        {site.dock && <Truck x={L.dock.x - 4} y={L.dock.y - 3.5} />}
        {site.bay.map((t, i) => (
          <Truck key={t.id} x={L.bays[i].x - 4} y={L.bays[i].y - 1.3} hold={t.hold} />
        ))}
        {site.road.map((t) => {
          const [x, y] = along(L.road, 0.25 + (t.progress ?? 0) * 0.7);
          return <Truck key={t.id} x={x - 4} y={y - 1.3} faded />;
        })}
      </svg>

      {/* HTML labels: sharp, translatable, focusable (plan principle 3) */}
      {L.blocks.map((b) => {
        const z = site.zones.find((x) => x.zone === b.zone);
        if (!z) return null;
        const Icon = ZONE_ICON[b.zone];
        const anchor = P(b.x + b.w / 2, b.y + b.d / 2, b.h + 9);
        const on = selected === b.zone;
        return (
          <button
            key={b.zone}
            onClick={() => onSelect(b.zone)}
            aria-pressed={on}
            style={pct(anchor)}
            className={cn(
              "absolute z-10 flex -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 text-left shadow-lift transition hover:-translate-y-[calc(100%+2px)]",
              on ? "border-ink bg-ink text-surface" : "border-line bg-[var(--glass-strong)] text-ink backdrop-blur",
            )}
          >
            <span className={cn("grid size-6 place-items-center rounded-full [&_svg]:size-3.5", on ? "bg-brand text-on-brand" : "bg-surface-3 text-ink-2")}>
              <Icon />
            </span>
            <span className="leading-tight whitespace-nowrap">
              <span className="block text-[11.5px] font-semibold">{z.title}</span>
              <span className={cn("flex items-center gap-1 text-[11px]", on ? "text-surface/80" : "text-muted")}>
                <span className={cn("size-1.5 rounded-full", DOT[z.tone])} aria-hidden />
                {z.value}
              </span>
            </span>
          </button>
        );
      })}
      {site.road.length > 0 &&
        (() => {
          const z = site.zones.find((x) => x.zone === "road");
          const [x, y] = along(L.road, 0.6);
          const a = P(x, y, 9);
          return (
            <button
              onClick={() => onSelect("road")}
              aria-pressed={selected === "road"}
              style={pct(a)}
              className={cn("absolute z-10 flex -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold shadow-lift", selected === "road" ? "border-ink bg-ink text-surface" : "border-line bg-[var(--glass-strong)] text-ink")}
            >
              <span className="size-1.5 rounded-full bg-info" aria-hidden />
              {z?.value ?? `${site.road.length} on the road`}
            </button>
          );
        })()}
      </div>
    </div>
  );
}
