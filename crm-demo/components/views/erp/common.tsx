"use client";
/** Shared by the operations pages: the industry gate and the small header bits. */
import { Factory, Repeat, Warehouse } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { erpOf } from "@/domain/erp/config";
import { useBlueprint, useData } from "@/store/crm";
import { Card } from "../../ui/Card";
import { Empty } from "../../ui/Bits";

/** Operations exist for manufacturing, trading and retail; production and quality only where something is made. */
export function OpsGate({ need = "ops", children }: { need?: "ops" | "make"; children: ReactNode }) {
  const data = useData();
  const bp = useBlueprint();
  const cfg = erpOf(data.workspace.industry);
  if (!data.erp || !cfg) {
    return (
      <Card className="mt-6">
        <Empty
          icon={<Repeat />}
          title={`${bp.name} runs on the CRM alone in this demo`}
          action={
            <Link href="/settings/#industry" className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-brand px-3.5 text-[13.5px] font-medium text-on-brand shadow-brand">
              <Repeat className="size-4" /> Switch to Manufacturing, Trading or Retail
            </Link>
          }
        >
          Orders, stock, purchase, production, dispatch and billing are shown for businesses that move goods.
        </Empty>
      </Card>
    );
  }
  if (need === "make" && !cfg.make) {
    return (
      <Card className="mt-6">
        <Empty
          icon={<Factory />}
          title={`${bp.company.short} doesn't make anything`}
          action={
            <Link href="/inventory/" className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-ink px-3.5 text-[13.5px] font-medium text-surface">
              <Warehouse className="size-4" /> Go to stores
            </Link>
          }
        >
          A {bp.name.toLowerCase()} business buys and resells, so there is no shop floor or final inspection. Stock, purchase, dispatch and billing work the same way.
        </Empty>
      </Card>
    );
  }
  return <>{children}</>;
}
