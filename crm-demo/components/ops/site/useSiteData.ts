"use client";
/** Everything the site model shows, derived from the domain (UI plan v2 principle 1: if no data is behind it, it doesn't move). */
import { useMemo } from "react";
import { erpOf } from "@/domain/erp/config";
import { dispatchQueues, rackFill, siteSummary, stationViews, type StationView, type StockStatus, type ZoneSummary } from "@/domain/erp/selectors";
import { endOfDay } from "@/domain/dates";
import { useData } from "@/store/crm";
import { useNow } from "@/store/ui";
import { siteLayout, type SiteLayout } from "./layout";

export interface SiteTruck {
  id: string;
  number: string;
  label: string;
  hold?: boolean;
  /** 0..1 along the road (in transit only) */
  progress?: number;
}

export interface SiteData {
  layout: SiteLayout;
  zones: ZoneSummary[];
  stations: StationView[];
  /** One bin per stocked item, in rack order */
  bins: { code: string; fill: number; status: StockStatus }[];
  bay: SiteTruck[];
  road: SiteTruck[];
  /** A supplier's delivery is due at the dock today */
  dock: { number: string; supplier: string } | null;
}

export function useSiteData(): SiteData | null {
  const data = useData();
  const now = useNow();
  return useMemo(() => {
    const erp = data.erp;
    const cfg = erpOf(data.workspace.industry);
    if (!erp || !cfg) return null;
    const q = dispatchQueues(data, now);
    const due = erp.purchaseOrders.filter((p) => p.status === "open" && p.expectedAt <= endOfDay(now)).sort((a, b) => a.expectedAt - b.expectedAt)[0];
    return {
      layout: siteLayout(cfg.make, cfg.stations),
      zones: siteSummary(data, now),
      stations: stationViews(data, now),
      bins: rackFill(erp).map((r) => ({ code: r.item.code, fill: r.fill, status: r.status })),
      bay: q.packed.slice(0, 2).map((v) => ({ id: v.sh.id, number: v.sh.number, label: v.account?.city ?? "", hold: !!v.hold })),
      road: q.transit.slice(0, 3).map((v) => ({ id: v.sh.id, number: v.sh.number, label: v.account?.city ?? "", progress: v.progress })),
      dock: due ? { number: due.number, supplier: erp.suppliers.find((s) => s.id === due.supplierId)?.name ?? "" } : null,
    };
  }, [data, now]);
}
