"use client";
/**
 * The site in real-time 3D (grey-box, daylight). Loaded lazily, only on capable desktops.
 * Same layout and data as the stills: machines turn because a work order is running at their station, racks fill with
 * stock on hand, trucks sit at the bay when packed and move along the road as checkpoints are reached.
 * Frames render on demand: nothing animates unless the data says something is moving.
 */
import { CameraControls, Edges, Html } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { StationView, ZoneId } from "@/domain/erp/selectors";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/hooks";
import { DOT, ZONE_ICON } from "../bits";
import type { Block, SiteLayout } from "./layout";
import type { SiteData } from "./useSiteData";

export type Tier = "high" | "standard";

// layout metres → three: x east, y up, z towards the viewer (south)
const CX = 60;
const CZ = 40;
const v3 = (x: number, y: number, h = 0) => new THREE.Vector3(x - CX, h, CZ - y);

function readColors() {
  const cs = getComputedStyle(document.documentElement);
  const c = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
  return {
    ground: c("--site-ground", "#e6ecf0"),
    top: c("--site-top", "#ffffff"),
    wall: c("--site-left", "#e4eaef"),
    floor: c("--site-floor", "#f4f6f8"),
    road: c("--site-road", "#c9d1d8"),
    tree: c("--site-tree", "#c2d8ae"),
    stock: c("--site-stock", "#9cb0c1"),
    truck: c("--site-truck", "#26323c"),
    brand: c("--brand", "#d6ff5f"),
    ok: c("--viz-1", "#6b9a12"),
    warn: c("--warn", "#b45309"),
    danger: c("--danger", "#c93636"),
    off: c("--line-2", "#cfd7de"),
  };
}
type Colors = ReturnType<typeof readColors>;

/** Camera home for a zone, computed from the layout so every industry's site frames itself */
function homeFor(layout: SiteLayout, zone: ZoneId): { pos: [number, number, number]; target: [number, number, number] } {
  const dir = new THREE.Vector3(0.42, 0.6, 0.68).normalize();
  // the whole site, with the road and its trucks leaving to the east
  let cx = layout.ground.w / 2 + 20;
  let cy = layout.ground.d / 2 - 8;
  let size = Math.max(layout.ground.w, layout.ground.d) * 1.95;
  const b = layout.blocks.find((x) => x.zone === zone);
  if (b) {
    cx = b.x + b.w / 2;
    cy = b.y + b.d / 2;
    size = Math.max(b.w, b.d) * 1.9 + 22;
  } else if (zone === "road") {
    const [a, c] = [layout.road[0], layout.road[layout.road.length - 1]];
    cx = (a[0] + c[0]) / 2;
    cy = (a[1] + c[1]) / 2;
    size = 95;
  }
  const t = v3(cx, cy);
  const p = t.clone().add(dir.multiplyScalar(size));
  return { pos: [p.x, p.y, p.z], target: [t.x, 0, t.z] };
}

function Box({ at, size, color, castShadow = true, onClick, onOver, onOut, edges = true }: { at: THREE.Vector3; size: [number, number, number]; color: string; castShadow?: boolean; onClick?: (e: ThreeEvent<MouseEvent>) => void; onOver?: () => void; onOut?: () => void; edges?: boolean }) {
  return (
    <mesh position={at} castShadow={castShadow} receiveShadow onClick={onClick} onPointerOver={onOver} onPointerOut={onOut}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.82} metalness={0.02} />
      {edges && <Edges threshold={20} color="#0f1720" transparent opacity={0.16} />}
    </mesh>
  );
}

function Building({ b, colors, hovered, selected, onSelect, setHover }: { b: Block; colors: Colors; hovered: boolean; selected: boolean; onSelect: (z: ZoneId) => void; setHover: (z: ZoneId | null) => void }) {
  const tint = selected ? new THREE.Color(colors.top).lerp(new THREE.Color(colors.brand), 0.4).getStyle() : hovered ? new THREE.Color(colors.top).lerp(new THREE.Color(colors.brand), 0.22).getStyle() : null;
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(b.zone);
  };
  const over = () => {
    setHover(b.zone);
    document.body.style.cursor = "pointer";
  };
  const out = () => {
    setHover(null);
    document.body.style.cursor = "";
  };
  const c = v3(b.x + b.w / 2, b.y + b.d / 2);
  if (!b.open) {
    return <Box at={new THREE.Vector3(c.x, b.h / 2, c.z)} size={[b.w, b.h, b.d]} color={tint ?? colors.top} onClick={click} onOver={over} onOut={out} />;
  }
  const wall = tint ?? colors.wall;
  const t = 0.5;
  return (
    <group>
      <Box at={new THREE.Vector3(c.x, 0.12, c.z)} size={[b.w, 0.24, b.d]} color={tint ? new THREE.Color(colors.floor).lerp(new THREE.Color(colors.brand), selected ? 0.16 : 0.1).getStyle() : colors.floor} castShadow={false} onClick={click} onOver={over} onOut={out} />
      <Box at={new THREE.Vector3(c.x, b.h / 2, c.z - b.d / 2 + t / 2)} size={[b.w, b.h, t]} color={wall} />
      <Box at={new THREE.Vector3(c.x, b.h / 2, c.z + b.d / 2 - t / 2)} size={[b.w, b.h, t]} color={wall} />
      <Box at={new THREE.Vector3(c.x - b.w / 2 + t / 2, b.h / 2, c.z)} size={[t, b.h, b.d]} color={wall} />
      <Box at={new THREE.Vector3(c.x + b.w / 2 - t / 2, b.h / 2, c.z)} size={[t, b.h, b.d]} color={wall} />
    </group>
  );
}

/** While any machine runs, redraw about 20 times a second: enough for a turning spindle, far cheaper than every frame */
function Ticker({ active }: { active: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => invalidate(), 50);
    return () => window.clearInterval(id);
  }, [active, invalidate]);
  return null;
}

function Machine({ x, y, state, colors, reduce }: { x: number; y: number; state: StationView["state"]; colors: Colors; reduce: boolean }) {
  const spindle = useRef<THREE.Mesh>(null);
  // the angle comes from the clock, so it turns smoothly at whatever rate frames arrive
  useFrame(({ clock }) => {
    if (state === "running" && !reduce && spindle.current) spindle.current.rotation.y = clock.elapsedTime * 4;
  });
  const at = v3(x, y);
  const lamp = state === "running" ? colors.ok : state === "attention" ? colors.warn : colors.off;
  return (
    <group position={at}>
      <Box at={new THREE.Vector3(0, 1.5, 0)} size={[4.4, 3, 4]} color={state === "running" ? new THREE.Color(colors.top).lerp(new THREE.Color(colors.brand), 0.45).getStyle() : state === "attention" ? new THREE.Color(colors.top).lerp(new THREE.Color(colors.warn), 0.18).getStyle() : colors.wall} />
      <mesh ref={spindle} position={[0, 3.35, 0]} castShadow>
        <cylinderGeometry args={[1.1, 1.1, 0.7, 24]} />
        <meshStandardMaterial color={colors.truck} roughness={0.45} metalness={0.5} />
      </mesh>
      <mesh position={[1.75, 4, 1.55]}>
        <cylinderGeometry args={[0.09, 0.09, 2, 8]} />
        <meshStandardMaterial color={colors.truck} />
      </mesh>
      <mesh position={[1.75, 5.1, 1.55]}>
        <sphereGeometry args={[0.38, 16, 12]} />
        <meshStandardMaterial color={lamp} emissive={state === "idle" ? "#000000" : lamp} emissiveIntensity={state === "idle" ? 0 : 1.2} />
      </mesh>
    </group>
  );
}

function Racks({ layout, bins, colors }: { layout: SiteLayout; bins: SiteData["bins"]; colors: Colors }) {
  const perRow = Math.ceil(Math.max(1, bins.length) / layout.racks.length);
  return (
    <group>
      {layout.racks.map((r, row) => {
        const slice = bins.slice(row * perRow, row * perRow + perRow);
        const bw = r.w / Math.max(perRow, 1);
        return (
          <group key={row}>
            <Box at={v3(r.x + r.w / 2, r.y + r.d / 2, 0.15)} size={[r.w, 0.3, r.d]} color={colors.off} castShadow={false} />
            {slice.map((bin, i) => {
              const h = 0.5 + bin.fill * 3.4;
              const color = bin.status === "short" ? colors.danger : bin.status === "low" ? colors.warn : colors.stock;
              return <Box key={bin.code} at={v3(r.x + i * bw + bw / 2, r.y + r.d / 2, 0.3 + h / 2)} size={[bw - 0.6, h, r.d - 0.4]} color={color} />;
            })}
          </group>
        );
      })}
    </group>
  );
}

function Truck3D({ x, y, colors, hold, heading = 0 }: { x: number; y: number; colors: Colors; hold?: boolean; heading?: number }) {
  const group = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const target = useMemo(() => v3(x, y), [x, y]);
  // glide to the new position when the shipment reaches a checkpoint
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (g.position.distanceTo(target) > 0.02) {
      g.position.lerp(target, Math.min(1, dt * 2.5));
      invalidate();
    }
  });
  return (
    <group ref={group} position={target} rotation={[0, heading, 0]}>
      <Box at={new THREE.Vector3(0, 2.1, 0)} size={[6.5, 3, 2.6]} color={colors.truck} />
      <Box at={new THREE.Vector3(4.3, 1.8, 0)} size={[2.1, 2.4, 2.4]} color={colors.brand} />
      {[-2.2, 0.4, 4.3].map((wx) =>
        [-1.2, 1.2].map((wz) => (
          <mesh key={`${wx}${wz}`} position={[wx, 0.55, wz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.55, 0.55, 0.4, 16]} />
            <meshStandardMaterial color="#14191d" roughness={0.9} />
          </mesh>
        )),
      )}
      {hold && (
        <mesh position={[0, 4.3, 0]}>
          <sphereGeometry args={[0.5, 16, 12]} />
          <meshStandardMaterial color={colors.danger} emissive={colors.danger} emissiveIntensity={1} />
        </mesh>
      )}
    </group>
  );
}

function Trees({ layout, colors }: { layout: SiteLayout; colors: Colors }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    layout.trees.forEach(([x, y], i) => {
      const p = v3(x, y, 2.6);
      m.makeScale(1, 1.3, 1).setPosition(p);
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [layout]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, layout.trees.length]} castShadow>
      <sphereGeometry args={[2.4, 14, 10]} />
      <meshStandardMaterial color={colors.tree} roughness={1} />
    </instancedMesh>
  );
}

function along(road: [number, number][], t: number): [number, number, number] {
  const seg = road.slice(1).map((p, i) => Math.hypot(p[0] - road[i][0], p[1] - road[i][1]));
  let left = Math.max(0, Math.min(1, t)) * seg.reduce((s, x) => s + x, 0);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i]) {
      const f = left / seg[i];
      const dx = road[i + 1][0] - road[i][0];
      const dy = road[i + 1][1] - road[i][1];
      return [road[i][0] + dx * f, road[i][1] + dy * f, Math.atan2(dy, dx)];
    }
    left -= seg[i];
  }
  const n = road.length - 1;
  return [road[n][0], road[n][1], 0];
}

function Road({ layout, colors }: { layout: SiteLayout; colors: Colors }) {
  const segs: [[number, number], [number, number], number][] = [
    [[4, 10], [116, 10], 6],
    [[92, 10], [92, 66], 5],
    ...layout.road.slice(1).map((p, i) => [layout.road[i], p, 6] as [[number, number], [number, number], number]),
  ];
  return (
    <group>
      {segs.map(([a, b, w], i) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const mid = v3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05);
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        return (
          <mesh key={i} position={mid} rotation={[-Math.PI / 2, 0, ang]} receiveShadow>
            <planeGeometry args={[len + w, w]} />
            <meshStandardMaterial color={colors.road} roughness={1} />
          </mesh>
        );
      })}
    </group>
  );
}

function Rig({ zone, layout, reduce }: { zone: ZoneId; layout: SiteLayout; reduce: boolean }) {
  const ref = useRef<CameraControls>(null);
  useEffect(() => {
    const h = homeFor(layout, zone);
    ref.current?.setLookAt(...h.pos, ...h.target, !reduce);
  }, [zone, layout, reduce]);
  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={18}
      maxDistance={320}
      minPolarAngle={0.35}
      maxPolarAngle={1.18}
      smoothTime={0.45}
      draggingSmoothTime={0.12}
      dollySpeed={0.5}
    />
  );
}

/** The production line: a dark strip linking the stations in flow order */
function Conveyor({ layout, colors }: { layout: SiteLayout; colors: Colors }) {
  if (layout.stations.length < 2) return null;
  const pts = layout.stations;
  return (
    <group>
      {pts.slice(1).map((p, i) => {
        const a = pts[i];
        const len = Math.hypot(p.x - a.x, p.y - a.y);
        const mid = v3((a.x + p.x) / 2, (a.y + p.y) / 2, 0.32);
        return (
          <mesh key={i} position={mid} rotation={[-Math.PI / 2, 0, Math.atan2(p.y - a.y, p.x - a.x)]} receiveShadow>
            <planeGeometry args={[len, 1.4]} />
            <meshStandardMaterial color={colors.truck} roughness={0.9} transparent opacity={0.55} />
          </mesh>
        );
      })}
    </group>
  );
}

export interface Site3DProps {
  site: SiteData;
  zone: ZoneId;
  selected: ZoneId | null;
  onSelect: (z: ZoneId) => void;
  tier: Tier;
  reduce: boolean;
  onFail: () => void;
  /** First frame is on screen (the stills underneath can go) */
  onReady: () => void;
}

export default function Site3D({ site, zone, selected, onSelect, tier, reduce, onFail, onReady }: Site3DProps) {
  const theme = useTheme();
  const [colors, setColors] = useState<Colors | null>(null);
  const [hover, setHover] = useState<ZoneId | null>(null);
  // labels live in one overlay we own (drei's default target isn't ready for the first label)
  const labels = useRef<HTMLDivElement>(null!);
  useEffect(() => {
    // theme tokens are CSS variables; read them after the theme attribute is applied
    const id = requestAnimationFrame(() => setColors(readColors()));
    return () => cancelAnimationFrame(id);
  }, [theme]);
  const L = site.layout;
  const shadows = tier === "high";
  if (!colors) return null;
  const stationState = (name: string) => site.stations.find((s) => s.name === name)?.state ?? "idle";

  return (
    <div className="relative h-full w-full">
    <Canvas
      frameloop="demand"
      shadows={shadows ? "percentage" : false}
      dpr={tier === "high" ? [1, 1.5] : 1}
      camera={{ fov: 32, position: homeFor(L, "overview").pos, near: 1, far: 900 }}
      gl={{ antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false }}
      onCreated={({ gl }) => {
        // neutral tone mapping keeps white models white (ACES washes them out)
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          onFail();
        });
        requestAnimationFrame(() => requestAnimationFrame(() => onReady()));
      }}
      onPointerMissed={() => setHover(null)}
      aria-hidden
    >
      <color attach="background" args={[colors.ground]} />
      <hemisphereLight args={["#ffffff", "#8d99a4", 0.75]} />
      <directionalLight position={[-70, 60, -40]} intensity={0.35} />
      <directionalLight
        position={[70, 120, 55]}
        intensity={2.1}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-90}
        shadow-camera-right={90}
        shadow-camera-top={90}
        shadow-camera-bottom={-90}
        shadow-bias={-0.0004}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[L.ground.w + 400, L.ground.d + 400]} />
        <meshStandardMaterial color={colors.ground} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[L.ground.w, L.ground.d]} />
        <meshStandardMaterial color={new THREE.Color(colors.ground).lerp(new THREE.Color("#8d99a4"), 0.12).getStyle()} roughness={1} />
      </mesh>
      <Conveyor layout={L} colors={colors} />
      <Road layout={L} colors={colors} />
      <Trees layout={L} colors={colors} />
      {L.blocks.map((b) => (
        <Building key={b.zone} b={b} colors={colors} hovered={hover === b.zone} selected={selected === b.zone} onSelect={onSelect} setHover={setHover} />
      ))}
      {L.stations.map((s) => (
        <Machine key={s.name} x={s.x} y={s.y} state={stationState(s.name)} colors={colors} reduce={reduce} />
      ))}
      <Racks layout={L} bins={site.bins} colors={colors} />
      {site.dock && <Truck3D x={L.dock.x} y={L.dock.y - 2} colors={colors} />}
      {site.bay.map((t, i) => (
        <Truck3D key={t.id} x={L.bays[i].x} y={L.bays[i].y} colors={colors} hold={t.hold} heading={Math.PI / 2} />
      ))}
      {site.road.map((t) => {
        const [x, y, a] = along(L.road, 0.25 + (t.progress ?? 0) * 0.7);
        return <Truck3D key={t.id} x={x} y={y} colors={colors} heading={-a} />;
      })}

      {/* labels: HTML anchored to the buildings (sharp text, keyboard focusable) */}
      {L.blocks.map((b) => {
        const z = site.zones.find((x) => x.zone === b.zone);
        if (!z) return null;
        const Icon = ZONE_ICON[b.zone];
        const on = selected === b.zone;
        return (
          <Html key={b.zone} position={v3(b.x + b.w / 2, b.y + b.d / 2, b.h + 5)} center zIndexRange={[10, 1]} portal={labels}>
            <button
              onClick={() => onSelect(b.zone)}
              aria-pressed={on}
              className={cn(
                "flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 text-left whitespace-nowrap shadow-lift transition",
                on ? "border-ink bg-ink text-surface" : "border-line bg-[var(--glass-strong)] text-ink",
              )}
            >
              <span className={cn("grid size-6 place-items-center rounded-full [&_svg]:size-3.5", on ? "bg-brand text-on-brand" : "bg-surface-3 text-ink-2")}>
                <Icon />
              </span>
              <span className="leading-tight">
                <span className="block text-[11.5px] font-semibold">{z.title}</span>
                <span className={cn("flex items-center gap-1 text-[11px]", on ? "text-surface/80" : "text-muted")}>
                  <span className={cn("size-1.5 rounded-full", DOT[z.tone])} aria-hidden />
                  {z.value}
                </span>
              </span>
            </button>
          </Html>
        );
      })}
      {site.road.length > 0 && (
        <Html position={v3(...(along(L.road, 0.65).slice(0, 2) as [number, number]), 8)} center zIndexRange={[10, 1]} portal={labels}>
          <button onClick={() => onSelect("road")} aria-pressed={selected === "road"} className={cn("flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold whitespace-nowrap shadow-lift", selected === "road" ? "border-ink bg-ink text-surface" : "border-line bg-[var(--glass-strong)] text-ink")}>
            <span className="size-1.5 rounded-full bg-info" aria-hidden />
            {site.road.length} on the road
          </button>
        </Html>
      )}
      <Rig zone={zone} layout={L} reduce={reduce} />
      <Ticker active={!reduce && site.stations.some((s) => s.state === "running")} />
    </Canvas>
    <div ref={labels} className="pointer-events-none absolute inset-0 overflow-hidden [&>div]:pointer-events-auto" />
    </div>
  );
}
