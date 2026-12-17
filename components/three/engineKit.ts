import * as THREE from "three";
import { CORE_TEETH, MODULE_TEETH, gearHoles, gearOutline, gearsClear, pitchRadius, ringGear, slotAngleYUp } from "@/lib/gear";
import { ENGINE } from "@/content/engine";
import { DAMP, DRIVE_SPEED, clamp, damp, heroExplode, heroSpeed, seg } from "@/lib/motion";
import { sceneState } from "@/lib/scroll-state";

/** Shared between the DOM slot and the scene: size of the view box, on-screen flag and the HTML tag overlay. */
export interface EngineLive {
  visible: boolean;
  w: number;
  h: number;
  /** [core, module 0..5] */
  tags: HTMLElement[];
}

type V2 = [number, number];
const M = ENGINE.module;
const TAU = Math.PI * 2;
const rad = (d: number) => (d * Math.PI) / 180;
/** The CSS poster draws M = 7.4px, so one world unit = 74 poster px. The camera reproduces its CSS perspective. */
const PX = 74;
const BED = 520 / PX;
const BED_R = 26 / PX;
const GEAR_Z = 0.26;
/** The drei View box is the gear stage plus this margin per side (styles/scenes.css .engine-view), so the bed can overhang the stage like the poster's does. */
export const VIEW_PAD = { x: 0.14, y: 0.1 } as const;
const LIME = "#D6FF5F";

const circlePts = (cx: number, cy: number, r: number, n = 28): V2[] => Array.from({ length: n }, (_, k) => [cx + r * Math.cos((k / n) * TAU), cy + r * Math.sin((k / n) * TAU)]);

/** Closed polylines as one LineSegments geometry at height z. */
function loops(z: number, contours: V2[][]) {
  const a: number[] = [];
  for (const c of contours) c.forEach((p, i) => { const q = c[(i + 1) % c.length]; a.push(p[0], p[1], z, q[0], q[1], z); });
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
}

/** Axis-aligned flat rectangles [x0, y0, x1, y1] as one triangle geometry at height z. */
function rects(z: number, list: number[][]) {
  const a: number[] = [];
  for (const [x0, y0, x1, y1] of list) a.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z);
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
}

/** Toothed rim + bore + lightening holes, extruded and centred on z. Groups: 0 = faces, 1 = walls (flat shaded). */
function gearGeometry(n: number, r: number, depth: number) {
  const shape = new THREE.Shape(gearOutline(n, r, M).map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of gearHoles(n, r, M)) shape.holes.push(new THREE.Path().absarc(h.x, h.y, h.r, 0, TAU, true));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.006, bevelSegments: 1, curveSegments: 24 });
  return g.translate(0, 0, -depth / 2);
}

function gearEdges(n: number, r: number, z: number) {
  return loops(z, [gearOutline(n, r, M), ...gearHoles(n, r, M).map((h) => circlePts(h.x, h.y, h.r))]);
}

function roundedSquare(s: number, r: number) {
  const h = s / 2;
  const sh = new THREE.Shape().moveTo(-h + r, -h).lineTo(h - r, -h);
  sh.absarc(h - r, -h + r, r, -Math.PI / 2, 0, false).lineTo(h, h - r);
  sh.absarc(h - r, h - r, r, 0, Math.PI / 2, false).lineTo(-h + r, h);
  sh.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI, false).lineTo(-h, -h + r);
  sh.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return sh;
}

function blobTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,.6)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Camera that matches the poster: CSS perspective 1600px with origin at 50% 30% of the stage, rig rotateX(52°)
 * (= 38° elevation) scaled by min(w,h)/560. w, h = stage size; the view box adds VIEW_PAD around it.
 */
function fitCamera(cam: THREE.PerspectiveCamera, w: number, h: number) {
  const W = w * (1 + 2 * VIEW_PAD.x);
  const H = h * (1 + 2 * VIEW_PAD.y);
  const ppu = (PX * Math.min(w, h)) / 560;
  const d = 1600 / ppu;
  cam.fov = (2 * Math.atan(H / 3200) * 180) / Math.PI;
  cam.near = d * 0.4;
  cam.far = d * 2;
  cam.position.set(0, d * Math.sin(rad(38)), d * Math.cos(rad(38)));
  cam.lookAt(0, 0, 0);
  cam.translateY((0.2 * h) / ppu);
  // principal point at the stage's 30% line, measured inside the taller view box
  cam.setViewOffset(1, 1, 0, 0.5 - (VIEW_PAD.y * h + 0.3 * h) / H, 1, 1);
  cam.aspect = W / H;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

interface GearRig {
  group: THREE.Group;
  spin: THREE.Group;
  shadow: THREE.Mesh;
  x: number;
  y: number;
  dx: number;
  dy: number;
  lift: number;
  phi0: number;
  ratio: number;
  top: number;
  shadowSize: number;
}

/**
 * The Connected Business Engine, procedural (no model files): a 36T core ("One database") and six 12T module
 * gears on one shared drive angle, sitting on a gridded bed. Built once; frame() mutates it from sceneState
 * (hero progress, pointer) so React never re-renders per frame.
 */
export function createEngine() {
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(o: T) => (disposables.push(o), o);

  const mat = {
    steel: keep(new THREE.MeshStandardMaterial({ color: "#A7B2BC", metalness: 0.7, roughness: 0.3 })),
    steelWall: keep(new THREE.MeshStandardMaterial({ color: "#5C6874", metalness: 0.65, roughness: 0.42 })),
    core: keep(new THREE.MeshStandardMaterial({ color: "#1D2831", metalness: 0.5, roughness: 0.45 })),
    coreWall: keep(new THREE.MeshStandardMaterial({ color: "#0E151A", metalness: 0.45, roughness: 0.5 })),
    bed: keep(new THREE.MeshStandardMaterial({ color: "#141E26", metalness: 0.15, roughness: 0.85 })),
    bedWall: keep(new THREE.MeshStandardMaterial({ color: "#0A1014", metalness: 0.1, roughness: 0.9 })),
    edge: keep(new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: 0.85 })),
    grid: keep(new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: 0.07, depthWrite: false })),
    rim: keep(new THREE.LineBasicMaterial({ color: "#2A3A47" })),
    lime: keep(new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.7, side: THREE.DoubleSide })),
    ring: keep(new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.5, side: THREE.DoubleSide })),
    pulse: keep(new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })),
    hub: keep(new THREE.MeshStandardMaterial({ color: "#141C22", metalness: 0.3, roughness: 0.6 })),
    hubRing: keep(new THREE.MeshBasicMaterial({ color: "#22303C", side: THREE.DoubleSide })),
  };
  const blob = keep(blobTexture());
  const shadowMat = keep(new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
  const bedShadowMat = keep(new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.85 }));

  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.x = -Math.PI / 2; // build in a y-up plane, lay it flat; local +z = up
  root.add(inner);

  // bed: rounded plate, faint lime grid, rim line and two corner brackets (same as the poster)
  const h = BED / 2;
  const bedShape = roundedSquare(BED, BED_R);
  const bed = new THREE.Mesh(keep(new THREE.ExtrudeGeometry(bedShape, { depth: 0.14, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.14)), [mat.bed, mat.bedWall]);
  const bedShadow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), bedShadowMat);
  bedShadow.scale.setScalar(BED * 1.55);
  bedShadow.position.z = -0.5;
  const step = 28 / PX;
  const grid: V2[][] = [];
  for (let v = -h + step; v < h - 0.05; v += step) grid.push([[v, -h + 0.04], [v, h - 0.04]], [[-h + 0.04, v], [h - 0.04, v]]);
  const gridSeg: number[] = [];
  grid.forEach(([a, b]) => gridSeg.push(a[0], a[1], 0.002, b[0], b[1], 0.002));
  const gridLines = new THREE.LineSegments(keep(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(gridSeg, 3))), mat.grid);
  const rimLine = new THREE.LineSegments(keep(loops(0.003, [bedShape.getPoints(8).map((p) => [p.x, p.y] as V2)])), mat.rim);
  const t = 2 / PX;
  const a = h - 14 / PX;
  const L = 22 / PX;
  const brackets = new THREE.Mesh(keep(rects(0.004, [[-a, a - t, -a + L, a], [-a, a - L, -a + t, a], [a - L, -a, a, -a + t], [a - t, -a, a, -a + L]])), mat.lime);
  inner.add(bedShadow, bed, gridLines, rimLine, brackets);

  // gears: core + six modules from the shared gear rules
  const gears: GearRig[] = [];
  const addGear = (n: number, r: number, depth: number, core: boolean, x: number, y: number, dx: number, dy: number, lift: number, phi0: number, ratio: number) => {
    const group = new THREE.Group();
    const spin = new THREE.Group();
    const top = depth / 2 + 0.013;
    spin.add(new THREE.Mesh(keep(gearGeometry(n, r, depth)), core ? [mat.core, mat.coreWall] : [mat.steel, mat.steelWall]));
    spin.add(new THREE.LineSegments(keep(gearEdges(n, r, top + 0.001)), mat.edge));
    const hub = Math.max(r * 0.15, M * 0.9);
    if (core) {
      const disc = new THREE.Mesh(keep(new THREE.CircleGeometry(hub * 1.9, 48)), mat.hub);
      disc.position.z = top + 0.002;
      const ring = new THREE.Mesh(keep(new THREE.RingGeometry(r * 0.82 - 0.014, r * 0.82 + 0.014, 128)), mat.ring);
      ring.position.z = top + 0.003;
      const hubLine = new THREE.Mesh(keep(new THREE.RingGeometry(hub * 1.9 - 0.012, hub * 1.9 + 0.012, 64)), mat.ring);
      hubLine.position.z = top + 0.004;
      spin.add(disc, ring, hubLine);
    } else {
      const ring = new THREE.Mesh(keep(new THREE.RingGeometry(hub * 1.9 - 0.02, hub * 1.9 + 0.02, 40)), mat.hubRing);
      ring.position.z = top + 0.002;
      const key = new THREE.Mesh(keep(rects(top + 0.003, [[-hub * 0.25, hub, hub * 0.25, hub + 0.068]])), mat.lime);
      spin.add(ring, key);
    }
    group.add(spin);
    const shadow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), shadowMat);
    shadow.position.set(x, y, 0.006);
    const shadowSize = (r + M) * 2.2;
    inner.add(group, shadow);
    gears.push({ group, spin, shadow, x, y, dx, dy, lift, phi0, ratio, top, shadowSize });
  };
  addGear(CORE_TEETH, pitchRadius(CORE_TEETH, M), 0.3, true, 0, 0, 0, 0, 0, 0, 1);
  const ring = Array.from({ length: 6 }, (_, i) => ringGear(i, slotAngleYUp(i), MODULE_TEETH, M));
  ring.forEach((g, i) => addGear(MODULE_TEETH, g.r, 0.24, false, g.x, g.y, Math.cos(g.th), Math.sin(g.th), ENGINE.lift[i], g.phi0, g.ratio));
  if (process.env.NODE_ENV !== "production" && !gearsClear(ring[0], ring[1])) console.warn("[engine] gear check failed: module gears touch");

  // lime pulse that runs once round the core when the train re-meshes
  const coreR = pitchRadius(CORE_TEETH, M) * 0.82;
  const pulse = new THREE.Mesh(keep(new THREE.RingGeometry(coreR - 0.04, coreR + 0.04, 48, 1, 0, 0.14 * TAU)), mat.pulse);
  pulse.position.z = gears[0].top + 0.006;
  gears[0].spin.add(pulse);

  let drive = 0;
  let pulseT = 0;
  let apartSeen = false;
  let tiltX = 0;
  let tiltY = rad(30);
  let camKey = "";
  const v = new THREE.Vector3();

  function frame(dt: number, camera: THREE.Camera, live: EngineLive) {
    dt = Math.min(Math.max(dt, 0), 0.05);
    if (live.w > 0 && live.h > 0 && (camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const key = `${live.w}x${live.h}`;
      if (key !== camKey) {
        camKey = key;
        fitCamera(camera as THREE.PerspectiveCamera, live.w, live.h);
      }
    }
    const p = sceneState.hero.progress;
    const ex = heroExplode(p);
    drive += dt * DRIVE_SPEED * heroSpeed(ex);
    if (ex > 0.5) apartSeen = true;
    if (apartSeen && ex < 0.03 && p > 0.6) {
      pulseT = 1;
      apartSeen = false;
    }
    pulseT = Math.max(0, pulseT - dt * 0.8);

    // pointer tilt (prototype: rotateX 52 - y·7, rotateZ -30 + x·9)
    tiltX = damp(tiltX, sceneState.pointer.y * rad(7), DAMP.pointer, dt);
    tiltY = damp(tiltY, rad(30) - sceneState.pointer.x * rad(9), DAMP.pointer, dt);
    root.rotation.set(tiltX, tiltY, 0);

    const spread = ENGINE.spread * ex;
    for (const g of gears) {
      g.group.position.set(g.x + g.dx * spread, g.y + g.dy * spread, GEAR_Z + g.lift * ex);
      g.spin.rotation.z = g.phi0 + g.ratio * drive;
      g.shadow.scale.setScalar(g.shadowSize * (1 + ex * 0.35));
    }
    shadowMat.opacity = 1 - ex * 0.65;
    mat.pulse.opacity = clamp(pulseT * 2.5);
    pulse.rotation.z = -drive + (1 - pulseT) * 1.2 * TAU;
    mat.ring.opacity = 0.5 + 0.5 * pulseT;

    // HTML tags follow their gears (upright, crisp text; module tags appear while apart)
    if (live.tags.length && live.w) {
      root.updateMatrixWorld(true);
      const tagO = seg(ex, 0.2, 0.6);
      gears.forEach((g, i) => {
        const el = live.tags[i];
        if (!el) return;
        const o = i === 0 ? 1 : tagO;
        el.style.opacity = o.toFixed(3);
        if (o <= 0) return;
        v.set(g.group.position.x, g.group.position.y, 0.19 + g.lift * ex + (i === 0 ? 30 : 28 + 20 * tagO) / PX).applyMatrix4(inner.matrixWorld).project(camera);
        const x = ((v.x + 1) / 2) * live.w * (1 + 2 * VIEW_PAD.x) - VIEW_PAD.x * live.w;
        const y = ((1 - v.y) / 2) * live.h * (1 + 2 * VIEW_PAD.y) - VIEW_PAD.y * live.h;
        el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;
      });
    }
  }

  function dispose() {
    disposables.forEach((d) => d.dispose());
  }

  return { root, frame, dispose };
}
