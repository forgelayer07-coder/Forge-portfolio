"use client";
/** Operations drawers, URL-driven like the CRM's: ?open=<document number> (SO-2041, WO-3009, INV/26-27/0145…), ?item=<code>. */
import { useSearchParams } from "next/navigation";
import { findDoc } from "@/domain/erp/selectors";
import { useNav } from "@/lib/hooks";
import { useData } from "@/store/crm";
import { Drawer } from "../../ui/Overlay";
import { InvoicePanel, ShipmentPanel } from "./MoneyPanels";
import { OrderPanel } from "./OrderPanel";
import { NotFound } from "./panelBits";
import { InspectionPanel, WorkOrderPanel } from "./ProductionPanels";
import { ItemPanel, PurchasePanel } from "./StockPanels";

function DocPanel({ number }: { number: string }) {
  const data = useData();
  const erp = data.erp;
  const ref = erp ? findDoc(erp, number) : null;
  if (!erp || !ref) return <NotFound what={number} />;
  switch (ref.kind) {
    case "so":
      return <OrderPanel id={ref.id} />;
    case "wo":
      return <WorkOrderPanel id={ref.id} />;
    case "qc":
      return <InspectionPanel id={ref.id} />;
    case "po":
      return <PurchasePanel id={ref.id} />;
    case "grn":
      return <PurchasePanel id={erp.grns.find((g) => g.id === ref.id)!.poId} />;
    case "shipment":
      return <ShipmentPanel id={ref.id} />;
    case "invoice":
      return <InvoicePanel id={ref.id} />;
    case "receipt": {
      const r = erp.receipts.find((x) => x.id === ref.id)!;
      if (r.allocations[0]) return <InvoicePanel id={r.allocations[0].invoiceId} />;
      return r.soId ? <OrderPanel id={r.soId} /> : <NotFound what={number} />;
    }
    case "adjustment":
      return <ItemPanel code={erp.items.find((i) => i.id === erp.adjustments.find((a) => a.id === ref.id)!.itemId)!.code} />;
  }
}

export function OpsDrawerHost() {
  const params = useSearchParams();
  const open = params.get("open");
  const item = params.get("item");
  const { closeDrawer } = useNav();
  return (
    <>
      <Drawer open={!!open} onClose={closeDrawer} label={`${open ?? "Document"} details`} wide>
        {open && <DocPanel key={open} number={open} />}
      </Drawer>
      <Drawer open={!!item} onClose={closeDrawer} label="Item details" wide>
        {item && <ItemPanel key={item} code={item} />}
      </Drawer>
    </>
  );
}
