"use client";

import { useEffect, useRef } from "react";
import { useTier } from "@/lib/useTier";
import { sceneState } from "@/lib/scroll-state";
import { clamp, lerp, plateLanded, plateLogo, plateSettle, plateTopView } from "@/lib/motion";
import { MODULES } from "@/content/engine";
import { PLATES } from "@/content/platform";

function Hex() {
  return (
    <>
      <i className="hex-under" />
      <i className="hex" />
      <svg className="hex-line" viewBox="0 0 100 115.47" preserveAspectRatio="none">
        <polygon points="50,1 99,29.3 99,86.2 50,114.5 1,86.2 1,29.3" />
      </svg>
    </>
  );
}

/**
 * How we build visual: three hexagon plates (core, configuration, custom) that land one by one, lock with a
 * short settle and rise to a top view where the stack reads as the ForgeLayer mark. Driven by
 * sceneState.build.progress (written by the section). Calm: the locked logo state.
 */
export function PlateStackSlot() {
  const tier = useTier();
  const stageRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const stack = stackRef.current;
    if (tier === null || !stage || !stack) return;
    const plates = Array.from(stack.querySelectorAll<HTMLElement>(".plate"));
    const fit = () => stack.style.setProperty("--k2", ((Math.min(stage.clientWidth, stage.clientHeight) / 520) * (tier === "full" ? 1 : 0.9)).toFixed(4));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);

    const draw = (p: number) => {
      const settle = plateSettle(p);
      const top = plateTopView(p);
      const gap = lerp(64, 30, settle);
      plates.forEach((pl, i) => {
        const t = plateLanded(p, i);
        pl.style.transform = `translate3d(0,0,${(i * gap + (1 - t) * 560).toFixed(1)}px)`;
        pl.style.opacity = clamp(t * 2.2).toFixed(3);
        pl.style.setProperty("--bz", `${(3 + 8 * clamp(settle)).toFixed(1)}px`);
      });
      const sz = -44 + 14 * clamp(p / 0.85);
      stack.style.transform = `scale(var(--k2,1)) rotateX(${(56 * (1 - top)).toFixed(2)}deg) rotateZ(${(sz * (1 - top)).toFixed(2)}deg)`;
      stage.style.perspectiveOrigin = `50% ${lerp(20, 50, top).toFixed(1)}%`;
      stack.style.setProperty("--logo", plateLogo(p).toFixed(3));
    };

    if (tier === "calm") {
      draw(1);
      return () => ro.disconnect();
    }
    let last = -1;
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const p = sceneState.build.progress;
      if (Math.abs(p - last) > 1e-4) draw((last = p));
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !raf) loop();
        else if (!e.isIntersecting && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "100px" },
    );
    draw((last = sceneState.build.progress));
    io.observe(stage);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [tier]);

  return (
    <div className="stack-visual" aria-hidden="true">
      <div className="stack-stage" ref={stageRef}>
        <div className="stack" ref={stackRef}>
          <div className="plate p-core" data-i="0">
            <Hex />
            <div className="plate-in">
              <span className="plate-tag">Core modules</span>
              <div className="blks">
                {MODULES.map((m) => (
                  <i key={m.key}>{m.label}</i>
                ))}
              </div>
            </div>
          </div>
          <div className="plate p-conf" data-i="1">
            <Hex />
            <div className="plate-in">
              <span className="plate-tag">Configuration</span>
              <div className="blks">
                <svg className="wf" viewBox="0 0 6 4" preserveAspectRatio="none">
                  <polyline points="1 1 3 1 5 1 5 3 3 3 1 3" />
                </svg>
                {PLATES.configuration.map((c) => (
                  <i key={c}>{c}</i>
                ))}
              </div>
            </div>
          </div>
          <div className="plate p-cust" data-i="2">
            <Hex />
            <div className="plate-in">
              <span className="plate-tag">Custom extensions</span>
              <div className="blks">
                <i className="wide">{PLATES.custom.wide}</i>
                {PLATES.custom.blocks.map((c) => (
                  <i key={c}>{c}</i>
                ))}
              </div>
            </div>
            <svg className="logo-glyph" viewBox="4 2 24 28">
              <path d="M9 13.5 16 9.5l7 4M9 18.5l7 4 7-4" />
              <circle cx="16" cy="16" r="2.2" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
