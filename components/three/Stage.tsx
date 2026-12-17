"use client";

import { useEffect, useState } from "react";
import { Canvas, advance } from "@react-three/fiber";
import { PerformanceMonitor, View } from "@react-three/drei";
import { gsap } from "@/lib/gsap";

/** Driven from gsap.ticker, after Lenis has moved the page, so 3D and DOM never drift by a frame (one loop for everything). */
function TickerLoop() {
  useEffect(() => {
    const tick = (time: number) => advance(time);
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);
  return null;
}

/**
 * The one WebGL context (plan budget): a fixed, transparent, click-through canvas behind the page.
 * Each 3D section renders a drei <View> that draws into its own box via scissor; offscreen views are skipped.
 * Stacking: this is the first child of <body> at z-index 0; the content above it must not paint opaque
 * backgrounds over a view's box.
 */
export default function Stage() {
  const [dpr, setDpr] = useState(() => Math.min(1.5, window.devicePixelRatio || 1));
  return (
    <Canvas
      frameloop="never"
      flat
      dpr={dpr}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none" }}
      aria-hidden="true"
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.domElement.addEventListener("webglcontextlost", () => window.dispatchEvent(new Event("fl:3d-off")));
      }}
    >
      <TickerLoop />
      <PerformanceMonitor onIncline={() => setDpr(Math.min(1.5, window.devicePixelRatio || 1))} onDecline={() => setDpr(1)} flipflops={3} onFallback={() => setDpr(1)} />
      <View.Port />
    </Canvas>
  );
}
