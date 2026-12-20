/**
 * The site model, in metres, shared by the stills (SVG) and the 3D view, so both always show the same plant.
 * x runs east (right), y runs north (towards the back), z is height. Manufacturing gets the full plant; trading and
 * retail get the warehouse-only variant (UI plan v2 §9).
 */
import type { ZoneId } from "@/domain/erp/selectors";

export interface Block {
  zone: ZoneId;
  label: string;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  /** Open-topped (cutaway) so what's inside shows: the shop floor and the stores */
  open?: boolean;
}

export interface SiteLayout {
  ground: { w: number; d: number };
  blocks: Block[];
  /** Machine positions inside the shop floor, in flow order */
  stations: { name: string; x: number; y: number }[];
  /** Rack rows inside the stores */
  racks: { x: number; y: number; w: number; d: number }[];
  /** Truck parking at the dispatch bay (packed shipments load here) */
  bays: { x: number; y: number }[];
  /** Supplier vehicle at the receiving dock */
  dock: { x: number; y: number };
  gate: { x: number; y: number };
  /** Road from the gate out to the customers, as a polyline */
  road: [number, number][];
  trees: [number, number][];
}

const TREES: [number, number][] = [
  [3, 3], [9, 2], [15, 4], [26, 2], [70, 3], [78, 2], [86, 4], [2, 14], [2, 76], [12, 79], [30, 78], [52, 79], [74, 78], [96, 78], [116, 76], [118, 62],
];

export function siteLayout(make: boolean, stations: string[]): SiteLayout {
  if (make) {
    const flow = stations.map((name, k) => {
      // two lines: the panel route along the front, kitting and testing at the back
      const front = ["Cutting & bending", "Powder coating", "Assembly", "Wiring"];
      const i = front.indexOf(name);
      if (i >= 0) return { name, x: 47 + i * 11, y: 32 };
      return { name, x: name === "Testing" ? 80 : 52 + k * 2, y: 52 };
    });
    return {
      ground: { w: 120, d: 80 },
      blocks: [
        { zone: "receiving", label: "Receiving", x: 6, y: 56, w: 22, d: 16, h: 7 },
        { zone: "stores", label: "Stores", x: 6, y: 22, w: 30, d: 30, h: 2.4, open: true },
        { zone: "floor", label: "Shop floor", x: 40, y: 22, w: 50, d: 40, h: 2.4, open: true },
        { zone: "quality", label: "Quality lab", x: 94, y: 46, w: 18, d: 16, h: 6 },
        { zone: "dispatch", label: "Dispatch bay", x: 94, y: 20, w: 20, d: 20, h: 7 },
        { zone: "office", label: "Office", x: 40, y: 4, w: 26, d: 12, h: 9 },
      ],
      stations: flow,
      racks: [0, 1, 2, 3].map((k) => ({ x: 10, y: 26 + k * 6.5, w: 22, d: 2 })),
      bays: [
        { x: 104, y: 14 },
        { x: 110, y: 14 },
      ],
      dock: { x: 17, y: 52 },
      gate: { x: 116, y: 8 },
      road: [
        [116, 8],
        [132, 8],
        [150, -4],
        [175, -4],
      ],
      trees: TREES,
    };
  }
  return {
    ground: { w: 120, d: 80 },
    blocks: [
      { zone: "receiving", label: "Receiving", x: 6, y: 56, w: 22, d: 16, h: 7 },
      { zone: "stores", label: "Warehouse", x: 32, y: 26, w: 54, d: 40, h: 2.4, open: true },
      { zone: "dispatch", label: "Dispatch bay", x: 92, y: 22, w: 22, d: 22, h: 7 },
      { zone: "office", label: "Office", x: 40, y: 4, w: 26, d: 12, h: 9 },
    ],
    stations: [],
    racks: [0, 1, 2, 3, 4].map((k) => ({ x: 36, y: 30 + k * 7, w: 46, d: 2.2 })),
    bays: [
      { x: 102, y: 16 },
      { x: 108, y: 16 },
    ],
    dock: { x: 17, y: 52 },
    gate: { x: 116, y: 8 },
    road: [
      [116, 8],
      [132, 8],
      [150, -4],
      [175, -4],
    ],
    trees: TREES,
  };
}

/** Isometric projection for the stills (screen units; y grows downwards on screen) */
export const ISO = { c: Math.cos(Math.PI / 6), s: Math.sin(Math.PI / 6) };
export const iso = (x: number, y: number, z = 0) => ({ x: (x - y) * ISO.c, y: -(x + y) * ISO.s - z });
