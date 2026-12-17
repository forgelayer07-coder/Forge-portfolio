"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { loadGsap, withGsap } from "@/lib/lazyGsap";
import { useTier, getTier } from "@/lib/useTier";
import { setLenis, scrollToElement } from "@/lib/smooth";
import { clamp, easeOut } from "@/lib/motion";

const REVEAL = "[data-reveal]:not(.in), [data-split]:not(.in), .split:not(.in), [data-inview]:not(.in)";
const samePath = (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");

/**
 * Site-wide motion (plan: one motion provider). Lenis on the Full tier only (phones never download it),
 * driven by GSAP's ticker and synced with ScrollTrigger; in-page anchors and "Skip animation" links;
 * reveal-on-scroll at top 85%; KPI count-up; hover tilt, border spotlight and magnetic buttons (Full, mouse).
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const tier = useTier();
  const pathname = usePathname();
  const router = useRouter();

  // Smooth scroll (Full only)
  useEffect(() => {
    if (tier !== "full") return;
    let cancelled = false;
    let cleanup = () => {};
    Promise.all([import("lenis"), loadGsap()]).then(([{ default: Lenis }, { gsap, ScrollTrigger }]) => {
      if (cancelled) return;
      const lenis = new Lenis({
        autoRaf: false,
        anchors: false,
        prevent: (node) => !!node.closest?.("textarea, select, .scroll, .ind-tabs, [data-lenis-prevent]"),
      });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      setLenis(lenis);
      cleanup = () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
        setLenis(null);
      };
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [tier]);

  // In-page anchors: smooth on Full (Lenis), native elsewhere; "Skip animation" jumps. Focus follows.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !url.hash) return;
      if (!samePath(url.pathname, location.pathname)) {
        // Hash link to another page (e.g. /#contact from a solution page): client-side navigation, then the
        // hash-landing effect below scrolls to the section.
        e.preventDefault();
        router.push(url.pathname + url.search + url.hash);
        return;
      }
      const el = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (!el) return;
      e.preventDefault();
      scrollToElement(el, { immediate: a.classList.contains("skip-anim") || getTier() === "calm" });
      if (location.hash !== url.hash) history.pushState(null, "", url.hash);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [router]);

  // Reveal at top 85% (Calm: everything shown at once). Re-scan on every route.
  useEffect(() => {
    if (tier === null) return;
    const els = document.querySelectorAll<HTMLElement>(REVEAL);
    if (tier === "calm") {
      els.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          en.target.classList.add("in");
          io.unobserve(en.target);
        }),
      { rootMargin: "0px 0px -15% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [tier, pathname]);

  // KPI count-up (sample data only); server HTML already holds the final value.
  useEffect(() => {
    if (tier === null || tier === "calm") return;
    const frames = new Set<number>();
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          io.unobserve(en.target);
          const el = en.target as HTMLElement;
          const to = parseFloat(el.dataset.count ?? "0");
          const dec = Number(el.dataset.dec ?? 0);
          const t0 = performance.now();
          const step = (now: number) => {
            const t = clamp((now - t0) / 1400);
            el.textContent = (to * easeOut(t)).toFixed(dec);
            if (t < 1) frames.add(requestAnimationFrame(step));
          };
          frames.add(requestAnimationFrame(step));
        }),
      { threshold: 0.6 },
    );
    document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      frames.forEach(cancelAnimationFrame);
    };
  }, [tier, pathname]);

  // Hover tilt + border spotlight (.tilt/.spot) and magnetic buttons (.mag): Full tier, mouse only.
  useEffect(() => {
    if (tier !== "full") return;
    let card: HTMLElement | null = null;
    let mag: HTMLElement | null = null;
    const resetCard = (el: HTMLElement) => {
      el.classList.remove("hovering");
      el.style.setProperty("--tx", "0deg");
      el.style.setProperty("--ty", "0deg");
    };
    const resetMag = (el: HTMLElement) => {
      el.classList.remove("magging");
      el.style.setProperty("--mgx", "0px");
      el.style.setProperty("--mgy", "0px");
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const t = e.target as Element | null;
      const c = (t?.closest?.(".tilt, .spot") as HTMLElement | null) ?? null;
      if (card && card !== c) resetCard(card);
      card = c;
      if (c) {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        c.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        c.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        if (c.classList.contains("tilt")) {
          c.style.setProperty("--tx", `${((x - 0.5) * 7).toFixed(2)}deg`);
          c.style.setProperty("--ty", `${((0.5 - y) * 7).toFixed(2)}deg`);
        }
        c.classList.add("hovering");
      }
      const m = (t?.closest?.(".mag") as HTMLElement | null) ?? null;
      if (mag && mag !== m) resetMag(mag);
      mag = m;
      if (m) {
        const r = m.getBoundingClientRect();
        m.classList.add("magging");
        m.style.setProperty("--mgx", `${((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1)}px`);
        m.style.setProperty("--mgy", `${((e.clientY - r.top - r.height / 2) * 0.35).toFixed(1)}px`);
      }
    };
    const leave = () => {
      if (card) resetCard(card);
      if (mag) resetMag(mag);
      card = mag = null;
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      leave();
    };
  }, [tier]);

  // ScrollTrigger sections depend on final font metrics and on each route's layout.
  useEffect(() => {
    if (tier === null || tier === "calm") return;
    return withGsap(({ ScrollTrigger }) => {
      const id = requestAnimationFrame(() => ScrollTrigger.refresh());
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
      return () => cancelAnimationFrame(id);
    });
  }, [tier, pathname]);

  // After client navigation to a URL with a hash, land on that element.
  useEffect(() => {
    if (!location.hash) return;
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el) return;
    const id = requestAnimationFrame(() => scrollToElement(el, { immediate: true }));
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return <>{children}</>;
}
