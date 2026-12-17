"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { useTier } from "@/lib/useTier";

const Stage = dynamic(() => import("./Stage"), { ssr: false });

/** If WebGL fails to start, drop the canvas and tell the posters to stay. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("[3d] stage disabled:", error);
    window.dispatchEvent(new Event("fl:3d-off"));
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Loads the shared canvas only on the Full tier, once the browser is idle (never blocks first paint). */
export function StageMount() {
  const tier = useTier();
  const [go, setGo] = useState(false);
  useEffect(() => {
    if (tier !== "full" || go) return;
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(() => setGo(true), { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(() => setGo(true), 300);
    return () => clearTimeout(id);
  }, [tier, go]);
  if (tier !== "full" || !go) return null;
  return (
    <Guard>
      <Stage />
    </Guard>
  );
}
