"use client";
/** The side panels are URL-driven (?deal=, ?account=), so a panel survives reload and can be shared or bookmarked. */
import { useSearchParams } from "next/navigation";
import { useNav } from "@/lib/hooks";
import { useBlueprint } from "@/store/crm";
import { Drawer } from "../ui/Overlay";
import { AccountPanel } from "./AccountPanel";
import { DealPanel } from "./DealPanel";

export function DrawerHost() {
  const params = useSearchParams();
  const dealId = params.get("deal");
  const accountId = params.get("account");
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
    </>
  );
}
