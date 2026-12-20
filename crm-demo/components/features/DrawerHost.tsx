"use client";
/** The side panels are URL-driven (?deal=, ?account=, ?open=, ?item=), so a panel survives reload and can be shared or bookmarked. */
import { useSearchParams } from "next/navigation";
import { useNav } from "@/lib/hooks";
import { useBlueprint } from "@/store/crm";
import { Drawer } from "../ui/Overlay";
import { AccountPanel } from "./AccountPanel";
import { DealPanel } from "./DealPanel";
import dynamic from "next/dynamic";

// operations drawers load on first use
const OpsDrawerHost = dynamic(() => import("./erp/OpsDrawerHost").then((m) => m.OpsDrawerHost), { ssr: false });

export function DrawerHost() {
  const params = useSearchParams();
  const dealId = params.get("deal");
  const accountId = params.get("account");
  const ops = params.has("open") || params.has("item");
  const { closeDrawer } = useNav();
  const v = useBlueprint().vocab;
  return (
    <>
      <Drawer open={!!dealId} onClose={closeDrawer} label={`${v.deal} details`}>
        {dealId && <DealPanel key={dealId} id={dealId} />}
      </Drawer>
      <Drawer open={!!accountId} onClose={closeDrawer} label={`${v.account} details`} wide>
        {accountId && <AccountPanel key={accountId} id={accountId} />}
      </Drawer>
      {ops && <OpsDrawerHost />}
    </>
  );
}
