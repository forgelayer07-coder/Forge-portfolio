"use client";

import { useEffect } from "react";
import { withGsap } from "@/lib/lazyGsap";
import { useTier } from "@/lib/useTier";
import { clamp, damp, DAMP, easeInOut, easeOut, lerp, seg, tween } from "@/lib/motion";
import { CORE, MODULES } from "@/content/engine";

/** Where each card starts (dx, dy px at 620px map width, rotation deg) before it moves into place. */
const SCATTER: Record<string, [number, number, number]> = {
  sales: [-84, -56, -12],
  purchase: [88, -66, 9],
  analytics: [-104, 6, -7],
  inventory: [104, 12, 12],
  finance: [-86, 64, -9],
  operations: [92, 70, 8],
};
const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Connected timeline (plan, percentages matching the durations): 0–45% cards move from scattered and tilted
 * into place; 45–70% links draw; 70–80% labels turn amber → lime; 80–100% the title appears and packets travel.
 * Full: scrubbed by scroll through the 200vh pin. Lite: plays once on entry (1.8 s). Calm: final state.
 */
export function ConnectedMotion() {
  const tier = useTier();

  useEffect(() => {
    if (tier === null) return;
    const section = document.getElementById("connected");
    const map = document.getElementById("connMap");
    const svg = document.getElementById("connLines") as SVGSVGElement | null;
    const hub = document.getElementById("hub");
    const hubName = document.getElementById("hubName");
    const hubLine = document.getElementById("hubLine");
    if (!section || !map || !svg || !hub || !hubName || !hubLine) return;
    const track = section.querySelector<HTMLElement>(".conn-track")!;
    const depts = Array.from(map.querySelectorAll<HTMLElement>(".dept"));
    const parts = depts.map((d) => ({ was: d.querySelector<HTMLElement>(".was")!, now: d.querySelector<HTMLElement>(".now")! }));
    const byKey = (k: string) => depts.find((d) => d.dataset.k === k)!;

    let links: SVGPathElement[] = [];
    let rests: SVGPathElement[] = [];
    let packets: SVGGElement[] = [];
    let pts: Array<[{ x: number; y: number }, { x: number; y: number }]> = [];
    let p = tier === "calm" ? 1 : 0;

    const centre = (el: HTMLElement) => ({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 });
    const path = (cls: string, d: string, len = false) => {
      const e = document.createElementNS(SVG_NS, "path");
      e.setAttribute("class", cls);
      e.setAttribute("d", d);
      if (len) {
        e.setAttribute("pathLength", "1");
        e.setAttribute("stroke-dasharray", "1 1");
      }
      return e;
    };
    const layout = () => {
      svg.setAttribute("viewBox", `0 0 ${map.clientWidth} ${map.clientHeight}`);
      const hc = centre(hub);
      pts = depts.map((d) => [centre(d), hc]);
      const ring = MODULES.map((m) => centre(byKey(m.key)));
      svg.replaceChildren();
      rests = ring.map((c, i) => {
        const n = ring[(i + 1) % ring.length];
        return svg.appendChild(path("rest", `M${c.x} ${c.y}L${n.x} ${n.y}`));
      });
      links = pts.map(([c, h]) => svg.appendChild(path("link", `M${c.x} ${c.y}L${h.x} ${h.y}`, true)));
      packets = [];
      pts.forEach(() => {
        for (let k = 0; k < 2; k++) {
          const g = document.createElementNS(SVG_NS, "g");
          g.setAttribute("class", "pkg");
          g.innerHTML = '<circle class="pk-ring" r="7"/><circle class="pk" r="3.5"/>';
          packets.push(svg.appendChild(g));
        }
      });
      draw(p);
    };

    function draw(v: number) {
      const k = clamp(map!.clientWidth / 620, 0.55, 1.2);
      const s = seg(v, 0.7, 0.8);
      depts.forEach((d, i) => {
        const [dx, dy, rot] = SCATTER[d.dataset.k ?? ""] ?? [0, 0, 0];
        const t = easeInOut(seg(v, i * 0.03, 0.3 + i * 0.03));
        d.style.transform = `translate(${(dx * k * (1 - t)).toFixed(1)}px,${(dy * k * (1 - t)).toFixed(1)}px) rotate(${(rot * (1 - t)).toFixed(2)}deg) scale(${(0.92 + 0.08 * t).toFixed(3)})`;
        d.style.opacity = (0.4 + 0.6 * t).toFixed(3);
        parts[i].was.style.opacity = (1 - s).toFixed(3);
        parts[i].now.style.opacity = s.toFixed(3);
        d.style.borderColor = s > 0.5 ? "rgba(214,255,95,.38)" : "";
      });
      const ht = easeOut(seg(v, 0.25, 0.45));
      hub!.style.opacity = ht.toFixed(3);
      hub!.style.transform = `scale(${(0.6 + 0.4 * ht).toFixed(3)})`;
      rests.forEach((e) => (e.style.opacity = seg(v, 0.3, 0.45).toFixed(3)));
      links.forEach((e, j) => (e.style.strokeDashoffset = (1 - seg(v, 0.45 + j * 0.03, 0.55 + j * 0.03)).toFixed(3)));
      const pt = seg(v, 0.8, 1);
      packets.forEach((g, i) => {
        const [c, h] = pts[i >> 1] ?? [{ x: 0, y: 0 }, { x: 0, y: 0 }];
        const out = i & 1;
        const f = clamp(pt * 1.6 - out * 0.6);
        const [a, b] = out ? [h, c] : [c, h];
        g.setAttribute("transform", `translate(${lerp(a.x, b.x, f).toFixed(1)} ${lerp(a.y, b.y, f).toFixed(1)})`);
        g.style.opacity = f > 0 && f < 1 ? "1" : "0";
      });
      hub!.style.setProperty("--pulse", ((pt * 3) % 1).toFixed(3));
      section!.style.setProperty("--fin", easeOut(seg(v, 0.8, 0.92)).toFixed(3));
    }

    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(map);
    document.fonts?.ready.then(layout);

    // Hover (mouse), keyboard focus, or tap (touch): the card's link lights and the hub explains what the module shares.
    let active = -1;
    const enter = (i: number) => {
      if (active !== -1 && active !== i) {
        links[active]?.classList.remove("hot");
        depts[active]?.classList.remove("hot");
      }
      active = i;
      links[i]?.classList.add("hot");
      depts[i].classList.add("hot");
      hubName.textContent = MODULES.find((m) => m.key === depts[i].dataset.k)?.label ?? "";
      hubLine.textContent = depts[i].dataset.why ?? "";
    };
    const leave = (i: number) => {
      links[i]?.classList.remove("hot");
      depts[i].classList.remove("hot");
      if (active === i) active = -1;
      hubName.textContent = CORE.label;
      hubLine.textContent = CORE.line;
    };
    const offs = depts.flatMap((d, i) => {
      const on = (e: PointerEvent) => e.pointerType === "mouse" && enter(i);
      const off = (e: PointerEvent) => e.pointerType === "mouse" && leave(i);
      const onFocus = () => enter(i);
      const offFocus = () => leave(i);
      const tap = (e: MouseEvent) => {
        if ((e as PointerEvent).pointerType === "mouse") return;
        if (active === i) leave(i);
        else enter(i);
      };
      d.addEventListener("pointerenter", on);
      d.addEventListener("pointerleave", off);
      d.addEventListener("click", tap);
      d.addEventListener("focus", onFocus);
      d.addEventListener("blur", offFocus);
      return [
        () => d.removeEventListener("pointerenter", on),
        () => d.removeEventListener("pointerleave", off),
        () => d.removeEventListener("click", tap),
        () => d.removeEventListener("focus", onFocus),
        () => d.removeEventListener("blur", offFocus),
      ];
    });

    let cleanupTier = () => {};
    if (tier === "full") {
      draw(p);
      cleanupTier = withGsap(({ gsap, ScrollTrigger }) => {
        let raw = 0;
        const st = ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", onUpdate: (s) => (raw = s.progress), onRefresh: (s) => (raw = s.progress) });
        raw = st.progress;
        const tick = (_t: number, deltaMs: number) => {
          const next = damp(p, raw, DAMP.pinned, Math.min(0.05, deltaMs / 1000));
          if (Math.abs(next - p) > 0.0003) draw((p = next));
        };
        gsap.ticker.add(tick);
        return () => {
          gsap.ticker.remove(tick);
          st.kill();
        };
      });
    } else if (tier === "lite") {
      let cancel = () => {};
      const io = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          io.disconnect();
          cancel = tween(1800, (v) => draw((p = v)));
        },
        { threshold: 0.35 },
      );
      io.observe(map);
      cleanupTier = () => {
        io.disconnect();
        cancel();
      };
    } else draw(1);

    return () => {
      cleanupTier();
      ro.disconnect();
      offs.forEach((f) => f());
    };
  }, [tier]);

  return null;
}
