"use client";

import { useEffect } from "react";
import { withGsap } from "@/lib/lazyGsap";
import { useTier } from "@/lib/useTier";
import { sceneState, trackPointer } from "@/lib/scroll-state";
import { clamp, damp, DAMP, heroExplode } from "@/lib/motion";

/**
 * Hero motion: ScrollTrigger gives raw progress through the hero track (280vh pinned on Full, normal scroll on Lite);
 * the ticker damps it and writes sceneState.hero.progress for the engine, and drives the board HUD, tilt and glow.
 */
export function HeroMotion() {
  const tier = useTier();

  useEffect(() => {
    if (tier === null || tier === "calm") {
      sceneState.hero.progress = 0;
      return;
    }
    const hero = document.querySelector<HTMLElement>(".hero");
    const track = hero?.querySelector<HTMLElement>(".hero-track");
    const board = document.getElementById("board");
    const hud = document.getElementById("hudState");
    const bar = document.getElementById("hudBar");
    const hint = document.getElementById("scrollHint");
    if (!hero || !track || !board || !hud || !bar || !hint) return;
    trackPointer();

    let raw = 0;
    let p = sceneState.hero.progress;
    let visible = true;
    let bx = 0, by = 0, hx = 70, hy = 40;
    let label = "";
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: "100px" });
    io.observe(track);

    const tick = (_t: number, deltaMs: number) => {
      if (!visible) return;
      const dt = Math.min(0.05, deltaMs / 1000);
      p = damp(p, raw, DAMP.hero, dt);
      sceneState.hero.progress = p;
      const ex = heroExplode(p);
      const next = ex < 0.04 ? "Connected" : ex > 0.96 ? "Disconnected" : p < 0.6 ? "Coming apart" : "Reconnecting";
      if (next !== label) {
        label = next;
        hud.textContent = next;
      }
      const warn = ex > 0.5;
      hud.style.color = warn ? "var(--warn)" : "";
      bar.style.background = warn ? "var(--warn)" : "";
      bar.style.setProperty("--c", (1 - ex).toFixed(3));
      const { x: nx, y: ny } = sceneState.pointer;
      bx = damp(bx, -ny * 5, DAMP.pointer, dt);
      by = damp(by, nx * 7, DAMP.pointer, dt);
      board.style.setProperty("--bx", `${bx.toFixed(2)}deg`);
      board.style.setProperty("--by", `${by.toFixed(2)}deg`);
      hx = damp(hx, (nx + 1) * 50, 5, dt);
      hy = damp(hy, (ny + 1) * 50, 5, dt);
      hero.style.setProperty("--hx", `${hx.toFixed(1)}%`);
      hero.style.setProperty("--hy", `${hy.toFixed(1)}%`);
      hint.style.opacity = clamp(1 - p * 12).toFixed(2);
    };
    const stop = withGsap(({ gsap, ScrollTrigger }) => {
      const st = ScrollTrigger.create({
        trigger: track,
        start: "top top",
        end: tier === "full" ? "bottom bottom" : "bottom top",
        onUpdate: (s) => (raw = s.progress),
        onRefresh: (s) => (raw = s.progress),
      });
      raw = st.progress;
      gsap.ticker.add(tick);
      return () => {
        gsap.ticker.remove(tick);
        st.kill();
      };
    });

    return () => {
      stop();
      io.disconnect();
      sceneState.hero.progress = 0;
      hud.textContent = "Connected";
      hud.style.color = bar.style.background = hint.style.opacity = "";
      bar.style.removeProperty("--c");
      ["--bx", "--by"].forEach((k) => board.style.removeProperty(k));
      ["--hx", "--hy"].forEach((k) => hero.style.removeProperty(k));
    };
  }, [tier]);

  return null;
}
