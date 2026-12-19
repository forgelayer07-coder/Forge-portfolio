"use client";
/** The "won" moment: a lime burst and a ring, from where the deal was dropped. Off under reduced motion. */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useUi } from "@/store/ui";

const N = 26;
const COLORS = ["var(--brand)", "var(--brand)", "#9fe03a", "var(--ink)", "#3cc8c8", "var(--brand-2)"];

export function Burst() {
  const burst = useUi((s) => s.burst);
  const reduce = useReducedMotion();
  if (reduce || !burst) return null;
  const { key, x, y } = burst;
  return (
    <div className="pointer-events-none fixed inset-0 z-[90]" aria-hidden>
      <AnimatePresence>
        <motion.div key={key} className="absolute" style={{ left: x, top: y }} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: 1.1, duration: 0.3 }}>
          <motion.span
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--brand)]"
            style={{ width: 24, height: 24 }}
            initial={{ scale: 0.4, opacity: 0.9 }}
            animate={{ scale: 9, opacity: 0 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          />
          {Array.from({ length: N }, (_, i) => {
            const a = (i / N) * Math.PI * 2 + ((key * 0.37) % 1);
            const dist = 70 + ((i * 53 + key * 17) % 90);
            const size = 5 + ((i * 7) % 6);
            const rot = (i * 47) % 360;
            return (
              <motion.span
                key={i}
                className="absolute rounded-[2px]"
                style={{ width: size, height: size * (i % 3 === 0 ? 2.2 : 1), background: COLORS[i % COLORS.length], marginLeft: -size / 2, marginTop: -size / 2 }}
                initial={{ x: 0, y: 0, rotate: 0, scale: 0.6, opacity: 1 }}
                animate={{ x: Math.cos(a) * dist, y: Math.sin(a) * dist + 60, rotate: rot + 180, scale: 1, opacity: 0 }}
                transition={{ duration: 1.1 + (i % 4) * 0.08, ease: [0.16, 1, 0.3, 1], opacity: { duration: 1.2, ease: "easeIn" } }}
              />
            );
          })}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
