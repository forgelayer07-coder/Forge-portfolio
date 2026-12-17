"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera, View } from "@react-three/drei";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createEngine, type EngineLive } from "./engineKit";

/** Neutral studio reflections for the steel, generated once (no HDR download). */
function StudioEnv() {
  const get = useThree((s) => s.get);
  useEffect(() => {
    const { gl, scene } = get();
    const pm = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pm.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.6;
    return () => {
      scene.environment = null;
      env.dispose();
      room.dispose();
      pm.dispose();
    };
  }, [get]);
  return null;
}

function Engine({ live, onReady }: { live: RefObject<EngineLive>; onReady: () => void }) {
  const engine = useMemo(() => createEngine(), []);
  const ready = useRef(false);
  useEffect(() => () => engine.dispose(), [engine]);
  useFrame((state, dt) => {
    const l = live.current;
    if (!l.visible && ready.current) return;
    engine.frame(dt, state.camera, l);
    if (!ready.current && l.w > 0) {
      ready.current = true;
      onReady();
    }
  });
  return <primitive object={engine.root} />;
}

/**
 * Hero 3D view: tracks the .engine-view box in the hero and renders into the shared canvas (components/three/Stage).
 * Camera, lights and environment live inside the View (plan fix: each view owns its camera and lighting).
 */
export default function HeroView({ live, onReady }: { live: RefObject<EngineLive>; onReady: () => void }) {
  return (
    <View className="engine-view">
      <PerspectiveCamera makeDefault manual />
      <StudioEnv />
      <ambientLight intensity={0.25} />
      <hemisphereLight args={["#DCE6EE", "#0B1115", 0.6]} />
      <directionalLight position={[-5, 10, 6]} intensity={2.2} color="#F2F3F0" />
      <directionalLight position={[6, 3, -7]} intensity={1.3} color="#D6FF5F" />
      <Engine live={live} onReady={onReady} />
    </View>
  );
}
