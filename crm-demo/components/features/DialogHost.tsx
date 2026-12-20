"use client";
/** Mounts every dialog once; each one opens itself when useUi().dialog names it. */
import { useState } from "react";
import { EnquiryDialog } from "./EnquiryDialog";
import { ActivityDialog, LostDialog, PromiseDialog, QualifyDialog, ReassignDialog, ResetDialog, ShortcutsDialog } from "./dialogs";
import dynamic from "next/dynamic";
import { useUi } from "@/store/ui";

// operations dialogs load the first time one is opened
const ErpDialogs = dynamic(() => import("./erp/dialogs").then((m) => m.ErpDialogs), { ssr: false });
const ERP_DIALOGS = new Set(["buy", "receive", "dispatch", "deliver", "payment", "adjust", "decide-adjustment", "release-hold", "cancel-so", "tally"]);

export function DialogHost() {
  return (
    <>
      <EnquiryDialog />
      <ActivityDialog />
      <QualifyDialog />
      <LostDialog />
      <PromiseDialog />
      <ReassignDialog />
      <ResetDialog />
      <ShortcutsDialog />
      <ErpHost />
    </>
  );
}

/** Mounted once an operations dialog has been asked for, then kept (so later ones open instantly and animate out) */
function ErpHost() {
  const type = useUi((st) => st.dialog?.type);
  const [used, setUsed] = useState(false);
  if (!used && type && ERP_DIALOGS.has(type)) setUsed(true);
  return used ? <ErpDialogs /> : null;
}
