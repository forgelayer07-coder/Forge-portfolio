"use client";
/** Mounts every dialog once; each one opens itself when useUi().dialog names it. */
import { EnquiryDialog } from "./EnquiryDialog";
import { ActivityDialog, LostDialog, PromiseDialog, QualifyDialog, ReassignDialog, ResetDialog, ShortcutsDialog } from "./dialogs";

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
    </>
  );
}
