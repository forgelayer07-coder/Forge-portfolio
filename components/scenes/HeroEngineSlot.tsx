"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useTier } from "@/lib/useTier";
import { hasWebGL2 } from "@/lib/tier";
import { CORE_TEETH, MODULE_TEETH, gearPath, pitchRadius, ringGear, slotAngleSvg } from "@/lib/gear";
import { CORE, MODULES } from "@/content/engine";
import type { EngineLive } from "@/components/three/engineKit";

const HeroView = dynamic(() => import("@/components/three/HeroView"), { ssr: false });

/* Poster: the prototype's CSS-3D rig at rest (meshed, drive 0). M = 7.4px; the rig is 560px, scaled to the stage. */
const M = 7.4;
const O = 280;
const LAYERS = [
  { z: 0, fill: "#0C1216" },
  { z: 4, fill: "url(#steelEdge)" },
  { z: 8, fill: "url(#steelEdge)" },
  { z: 12, fill: "url(#steel)" },
];
const POSTER = [
  { core: true, n: CORE_TEETH, r: pitchRadius(CORE_TEETH, M), x: 0, y: 0, phi0: 0, tag: CORE.label },
  ...MODULES.map((m, i) => {
    const g = ringGear(i, slotAngleSvg(i), MODULE_TEETH, M);
    return { core: false, n: MODULE_TEETH, r: g.r, x: g.x, y: g.y, phi0: g.phi0, tag: m.label };
  }),
].map((g) => ({ ...g, ra: g.r + M, d: gearPath(g.n, g.r, M), hub: Math.max(g.r * 0.15, 6), deg: ((g.phi0 * 180) / Math.PI).toFixed(2) }));
const px = (v: number) => `${v.toFixed(2)}px`;

function PosterGear({ g }: { g: (typeof POSTER)[number] }) {
  const size = g.ra * 2;
  const vb = `${-g.ra - 2} ${-g.ra - 2} ${size + 4} ${size + 4}`;
  const ring = (g.r * 0.82).toFixed(1);
  return (
    <>
      <div className="gs" style={{ left: px(O + g.x - g.ra * 1.1), top: px(O + g.y - g.ra * 1.1), width: px(g.ra * 2.2), height: px(g.ra * 2.2) }} />
      <div className="g" style={{ left: px(O + g.x - g.ra), top: px(O + g.y - g.ra), width: px(size), height: px(size), transform: "translate3d(0,0,14px)" }}>
        {LAYERS.map((L, li) => (
          <svg key={li} viewBox={vb} style={{ transform: `translateZ(${L.z}px) rotate(${g.deg}deg)` }}>
            {li === 3 ? <path d={g.d} fill={L.fill} fillRule="evenodd" stroke="#D6FF5F" strokeOpacity={0.85} strokeWidth={1.2} /> : <path d={g.d} fill={L.fill} fillRule="evenodd" />}
            {li === 3 &&
              (g.core ? (
                <>
                  <circle r={ring} fill="none" stroke="#D6FF5F" strokeOpacity={0.5} strokeWidth={2} />
                  <circle r={(g.hub * 1.9).toFixed(1)} fill="#141C22" stroke="#D6FF5F" strokeOpacity={0.6} strokeWidth={2} />
                </>
              ) : (
                <>
                  <circle r={(g.hub * 1.9).toFixed(1)} fill="none" stroke="#22303C" strokeWidth={3} />
                  <rect x={-g.hub * 0.25} y={-g.hub - 3} width={g.hub * 0.5} height={5} fill="#D6FF5F" />
                </>
              ))}
          </svg>
        ))}
        <span className={`gtag${g.core ? " core" : ""}`} style={{ opacity: g.core ? 1 : 0, transform: `translate(-50%,-50%) translateZ(${g.core ? 30 : 28}px) rotateZ(30deg) rotateX(-52deg)` }}>
          {g.tag}
        </span>
      </div>
    </>
  );
}

/**
 * Hero visual. Every tier gets the poster (server-rendered CSS-3D rig, no JS needed). On Full, the WebGL engine
 * (components/three/HeroView) renders into this box through the shared canvas; when its first frame is drawn the
 * poster fades out underneath the live gears. If WebGL fails or the context is lost, the poster comes back.
 */
export function HeroEngineSlot() {
  const tier = useTier();
  const stageRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<HTMLDivElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const live = useRef<EngineLive>({ visible: true, w: 0, h: 0, tags: [] });
  const [ready, setReady] = useState(false);
  const [off, setOff] = useState(false);
  const want3d = tier !== null && tier !== "calm" && !off && (tier === "full" || hasWebGL2());
  const onReady = useCallback(() => setReady(true), []);

  // adjust state during render: leaving Full resets the swap
  const [prevWant, setPrevWant] = useState(want3d);
  if (prevWant !== want3d) {
    setPrevWant(want3d);
    if (!want3d) setReady(false);
  }

  useEffect(() => {
    const kill = () => setOff(true);
    window.addEventListener("fl:3d-off", kill);
    return () => window.removeEventListener("fl:3d-off", kill);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const rig = rigRef.current;
    if (tier === null || !stage || !rig) return;
    const fit = () => {
      const l = live.current;
      l.w = stage.clientWidth;
      l.h = stage.clientHeight;
      rig.style.setProperty("--k", ((Math.min(l.w, l.h) / 560) * (tier === "full" ? 1 : 0.88)).toFixed(4));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    const io = new IntersectionObserver(
      ([e]) => {
        live.current.visible = e.isIntersecting;
      },
      { rootMargin: "64px" },
    );
    io.observe(stage);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, [tier]);

  useEffect(() => {
    live.current.tags = want3d && tagsRef.current ? (Array.from(tagsRef.current.children) as HTMLElement[]) : [];
  }, [want3d]);

  return (
    <div className={`gear-stage${want3d && ready ? " is-3d" : ""}`} ref={stageRef}>
      <div className="rig" ref={rigRef}>
        <div className="bed" />
        {POSTER.map((g) => (
          <PosterGear key={g.tag} g={g} />
        ))}
      </div>
      {want3d && (
        <>
          <HeroView live={live} onReady={onReady} />
          <div className="engine-tags" ref={tagsRef}>
            {POSTER.map((g) => (
              <span key={g.tag} className={`gtag${g.core ? " core" : ""}`} style={{ opacity: 0 } as CSSProperties}>
                {g.tag}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
