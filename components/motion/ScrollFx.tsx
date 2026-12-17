"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { withGsap } from "@/lib/lazyGsap";
import { useTier } from "@/lib/useTier";
import { clamp, damp, easeOut } from "@/lib/motion";

/**
 * Scroll-linked details (prototype tick loop): progress bar, marquee offset + velocity skew, demo window
 * rising from a 3D tilt, approach rail + lit steps, parallax letters, contact headline scale, footer wordmark
 * fill. Full: one GSAP ticker callback with cached measurements. Lite/Calm: final static values.
 */
export function ScrollFx() {
  const tier = useTier();
  const pathname = usePathname();

  useEffect(() => {
    if (tier === null) return;
    const q = (s: string) => document.querySelector<HTMLElement>(s);
    const progress = q("#progress");
    const marquee = q("#marquee");
    const app = q("#appMock");
    const steps = q("#steps");
    const rail = steps?.querySelector<HTMLElement>(".rail") ?? null;
    const stepEls = steps ? Array.from(steps.querySelectorAll<HTMLElement>(".step")) : [];
    const contact = q("#contact");
    const foot = q(".foot-word");
    const letters = Array.from(document.querySelectorAll<HTMLElement>("[data-parallax]"));
    const docH = () => document.documentElement.scrollHeight - innerHeight;

    if (tier !== "full") {
      rail?.style.setProperty("--fill", "1");
      stepEls.forEach((s) => s.classList.add("lit"));
      app?.style.setProperty("--rise", "1");
      contact?.style.setProperty("--sc", "1");
      letters.forEach((l) => l.style.setProperty("--py", "0px"));
      marquee?.style.setProperty("--mq", "0px");
      marquee?.style.setProperty("--sk", "0deg");
      foot?.style.setProperty("--fw", "0%");
      let raf = 0;
      const onScroll = () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          progress?.style.setProperty("--sp", clamp(scrollY / Math.max(1, docH())).toFixed(4));
        });
      };
      onScroll();
      addEventListener("scroll", onScroll, { passive: true });
      return () => {
        removeEventListener("scroll", onScroll);
        cancelAnimationFrame(raf);
      };
    }

    const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
    let m = { vh: 1, max: 1, mqTop: 0, mqHalf: 1, appTop: 0, stepsTop: 0, stepsH: 1, stepOff: [] as number[], cTop: 0, fTop: 0, fH: 1, letters: [] as { mid: number; f: number }[] };
    const measure = () => {
      m = {
        vh: innerHeight,
        max: Math.max(1, docH()),
        mqTop: marquee?.parentElement ? top(marquee.parentElement) : 0,
        mqHalf: marquee ? Math.max(1, marquee.scrollWidth / 2) : 1,
        appTop: app?.parentElement ? top(app.parentElement) : 0,
        stepsTop: steps ? top(steps) : 0,
        stepsH: steps ? Math.max(1, steps.offsetHeight) : 1,
        stepOff: stepEls.map((s) => s.offsetTop + 24),
        cTop: contact ? top(contact) : 0,
        fTop: foot ? top(foot) : 0,
        fH: foot ? Math.max(1, foot.offsetHeight) : 1,
        letters: letters.map((l) => {
          const row = l.parentElement as HTMLElement;
          return { mid: top(row) + row.offsetHeight / 2, f: Number(l.dataset.parallax ?? 0) };
        }),
      };
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    document.fonts?.ready.then(measure);

    let prevY = scrollY;
    let sk = 0;
    const tick = (_t: number, deltaMs: number) => {
      const dt = Math.min(0.05, deltaMs / 1000);
      const y = scrollY;
      progress?.style.setProperty("--sp", clamp(y / m.max).toFixed(4));
      if (marquee) {
        sk = damp(sk, clamp((y - prevY) * 0.12, -10, 10), 6, dt);
        const off = -((((y - m.mqTop + m.vh) * 0.45) % m.mqHalf) + m.mqHalf) % m.mqHalf;
        marquee.style.setProperty("--mq", `${off.toFixed(1)}px`);
        marquee.style.setProperty("--sk", `${(-sk).toFixed(2)}deg`);
      }
      app?.style.setProperty("--rise", easeOut(clamp((y + m.vh - m.appTop) / (m.vh * 0.8))).toFixed(3));
      if (rail) {
        const fill = clamp((y + m.vh * 0.6 - m.stepsTop) / m.stepsH);
        rail.style.setProperty("--fill", fill.toFixed(3));
        stepEls.forEach((s, i) => s.classList.toggle("lit", m.stepOff[i] <= fill * m.stepsH));
      }
      letters.forEach((l, i) => {
        const L = m.letters[i];
        if (L) l.style.setProperty("--py", `${((L.mid - (y + m.vh / 2)) * -L.f).toFixed(1)}px`);
      });
      contact?.style.setProperty("--sc", (0.9 + 0.1 * easeOut(clamp((y + m.vh - m.cTop) / (m.vh * 0.6)))).toFixed(3));
      foot?.style.setProperty("--fw", `${(clamp((y + m.vh - m.fTop - m.fH * 0.2) / (m.fH * 1.4)) * 100).toFixed(1)}%`);
      prevY = y;
    };
    const stop = withGsap(({ gsap }) => {
      gsap.ticker.add(tick);
      return () => gsap.ticker.remove(tick);
    });
    return () => {
      stop();
      ro.disconnect();
    };
  }, [tier, pathname]);

  return null;
}
