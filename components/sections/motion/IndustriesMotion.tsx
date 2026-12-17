"use client";

import { useEffect } from "react";
import { useTier } from "@/lib/useTier";
import { selectIndustry, sceneState } from "@/lib/scroll-state";
import { INDUSTRIES } from "@/content/industries";

const BACK = "cubic-bezier(.2,.9,.25,1.15)";
const OUT = "cubic-bezier(.215,.61,.355,1)";

/**
 * Industries switch (DOM writes the store; the engine reads it). Full: head fades, module cards flip one by
 * one with a two-step rotateX (never mirrored text), workflow chips slide in. Lite: text swaps with a fade.
 * Calm: instant. Auto-advances once through the list while on screen, until the visitor takes over.
 */
export function IndustriesMotion() {
  const tier = useTier();

  useEffect(() => {
    if (tier === null) return;
    const tabsRow = document.getElementById("indTabs");
    const panel = document.getElementById("indPanel");
    const name = document.getElementById("indName");
    const line = document.getElementById("indLine");
    const badge = document.getElementById("indBadge");
    const flow = document.getElementById("iflow");
    if (!tabsRow || !panel || !name || !line || !badge || !flow) return;
    const tabs = Array.from(tabsRow.querySelectorAll<HTMLButtonElement>(".ind-tab"));
    const mods = Array.from(panel.querySelectorAll<HTMLElement>(".mods > .mod"));
    const badgeText = badge.querySelector("span")!;
    const anims = new Set<Animation>();
    const track = (a: Animation) => {
      anims.add(a);
      a.finished.then(() => anims.delete(a), () => anims.delete(a));
      return a;
    };
    const canAnimate = tier !== "calm" && typeof Element.prototype.animate === "function";
    let cur = sceneState.industry.index;
    let token = 0;

    const swapHead = (i: number) => {
      const d = INDUSTRIES[i];
      name.textContent = d.name;
      line.textContent = d.line;
      badgeText.textContent = d.engine ? "Worked example" : "Configured on request";
      badge.classList.toggle("req", !d.engine);
    };
    const renderFlow = (i: number, anim: boolean) => {
      flow.replaceChildren(
        ...INDUSTRIES[i].flow.map((f, k) => {
          const li = document.createElement("li");
          const b = document.createElement("b");
          b.textContent = String(k + 1);
          li.append(b, f);
          if (anim) track(li.animate([{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 200 + k * 70, easing: OUT, fill: "backwards" }));
          return li;
        }),
      );
    };

    function set(i: number, animate: boolean) {
      if (i === cur) return;
      cur = i;
      const my = ++token;
      const d = INDUSTRIES[i];
      const anim = animate && canAnimate;
      tabs.forEach((t, j) => {
        t.setAttribute("aria-selected", String(j === i));
        t.tabIndex = j === i ? 0 : -1;
      });
      panel!.setAttribute("aria-labelledby", `tab-${i}`);
      if (animate && tabsRow!.scrollWidth > tabsRow!.clientWidth + 2) {
        const dx = tabs[i].getBoundingClientRect().left - tabsRow!.getBoundingClientRect().left - 20;
        tabsRow!.scrollTo({ left: tabsRow!.scrollLeft + dx, behavior: tier === "calm" ? "auto" : "smooth" });
      }
      selectIndustry(i, anim);
      anims.forEach((a) => a.cancel());

      if (!anim) {
        swapHead(i);
        mods.forEach((m, k) => {
          m.querySelector(".mod-name")!.textContent = d.modules[k];
          m.classList.add("lit");
        });
        renderFlow(i, false);
        return;
      }
      [name, line, badge].forEach((el, k) =>
        track(el!.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-8px)" }], { duration: 160, delay: k * 40, fill: "forwards" })).finished.then(() => {
          if (my !== token) return;
          if (k === 0) swapHead(i);
          track(el!.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: OUT, fill: "forwards" }));
        }, () => {}),
      );
      const flip = tier === "full";
      mods.forEach((m, k) => {
        const label = m.querySelector(".mod-name")!;
        m.classList.remove("lit");
        const out = flip ? [{ transform: "rotateX(0deg)" }, { transform: "rotateX(90deg)" }] : [{ opacity: 1 }, { opacity: 0 }];
        const back = flip ? [{ transform: "rotateX(-90deg)" }, { transform: "rotateX(0deg)" }] : [{ opacity: 0 }, { opacity: 1 }];
        track(m.animate(out, { duration: flip ? 170 : 150, delay: k * 55, easing: "ease-in", fill: "forwards" })).finished.then(() => {
          if (my !== token) return;
          label.textContent = INDUSTRIES[cur].modules[k];
          track(m.animate(back, { duration: flip ? 420 : 260, easing: flip ? BACK : OUT, fill: "forwards" })).finished.then(() => my === token && m.classList.add("lit"), () => {});
        }, () => {});
      });
      renderFlow(i, true);
    }

    // Visitor input
    let user = false;
    const onClick = (e: MouseEvent) => {
      const t = (e.target as Element).closest<HTMLButtonElement>(".ind-tab");
      if (!t) return;
      user = true;
      set(tabs.indexOf(t), true);
    };
    const onKey = (e: KeyboardEvent) => {
      const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
      if (!step && e.key !== "Home" && e.key !== "End") return;
      e.preventDefault();
      user = true;
      const n = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (cur + step + tabs.length) % tabs.length;
      set(n, true);
      tabs[n].focus();
    };
    const onTouch = () => (user = true);
    tabsRow.addEventListener("click", onClick);
    tabsRow.addEventListener("keydown", onKey);
    tabsRow.addEventListener("pointerdown", onTouch);

    // One guided pass through the list while the panel is on screen (not on Calm).
    let timer = 0;
    let count = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        clearInterval(timer);
        if (!e.isIntersecting || tier === "calm") return;
        timer = window.setInterval(() => {
          if (user || count >= INDUSTRIES.length - 1) return clearInterval(timer);
          count++;
          set((cur + 1) % INDUSTRIES.length, true);
        }, 3200);
      },
      { threshold: 0.5 },
    );
    io.observe(panel);

    return () => {
      clearInterval(timer);
      io.disconnect();
      tabsRow.removeEventListener("click", onClick);
      tabsRow.removeEventListener("keydown", onKey);
      tabsRow.removeEventListener("pointerdown", onTouch);
      token++;
      anims.forEach((a) => a.cancel());
    };
  }, [tier]);

  return null;
}
