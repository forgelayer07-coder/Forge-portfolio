"use client";
/** Ctrl/⌘ K: search every record and run any action from the keyboard. */
import * as D from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight, Boxes, Building, ChartColumn, ClipboardCheck, Cog, Cuboid, Factory, FileCode, FileText, Inbox, Keyboard, Landmark, LayoutDashboard,
  LayoutGrid, Moon, Package, PackageOpen, Plus, ReceiptText, Repeat, RotateCcw, ScrollText, Search, Settings, ShieldCheck, ShoppingBag,
  SquareKanban, Sun, Truck, UserRound, Warehouse,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { inr } from "@/domain/money";
import { ROLE_LABEL } from "@/domain/policy";
import { quoteLabel } from "@/domain/quote";
import { accountOf } from "@/domain/selectors";
import { isOpen } from "@/domain/stages";
import { useNav, useTheme } from "@/lib/hooks";
import { springSoft } from "@/lib/motion";
import { applyTheme } from "@/lib/theme";
import { useBlueprint, useCrm, useData } from "@/store/crm";
import { useUi } from "@/store/ui";
import { OrgMark } from "../ui/Avatar";
import { Kbd } from "../ui/Field";

function Item({ children, onSelect, value, keywords, icon, hint }: { children: ReactNode; onSelect: () => void; value: string; keywords?: string[]; icon?: ReactNode; hint?: ReactNode }) {
  return (
    <Command.Item
      value={value}
      keywords={keywords}
      onSelect={onSelect}
      className="flex h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-[13.5px] text-ink select-none data-[selected=true]:bg-surface-3 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted"
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="shrink-0 text-[12px] text-muted">{hint}</span>}
    </Command.Item>
  );
}

const group = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted [&_[cmdk-group-heading]]:uppercase";

export function CommandPalette() {
  const open = useUi((s) => s.palette);
  const setPalette = useUi((s) => s.setPalette);
  const data = useData();
  const bp = useBlueprint();
  const router = useRouter();
  const { openDeal, openAccount, openQuote, openDoc, openItem } = useNav();
  const erp = data.erp;
  const theme = useTheme();
  const v = bp.vocab;

  const run = (fn: () => void) => () => {
    setPalette(false);
    fn();
  };
  const go = (href: string) => run(() => router.push(href));

  const deals = [...data.deals].sort((a, b) => Number(isOpen(b.stage)) - Number(isOpen(a.stage)) || b.lastActivityAt - a.lastActivityAt);
  const quotes = [...data.quotes].filter((q) => q.status !== "superseded").sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <D.Root open={open} onOpenChange={setPalette}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-[70] bg-[rgb(10_15_20/.36)] backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} />
            </D.Overlay>
            <div className="pointer-events-none fixed inset-0 z-[71] flex justify-center px-3 pt-[12vh]">
              <D.Content asChild forceMount aria-describedby={undefined}>
                <motion.div
                  className="glass-strong pointer-events-auto h-fit w-full max-w-[640px] overflow-hidden rounded-2xl border border-line shadow-pop outline-none"
                  initial={{ opacity: 0, y: -10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1, transition: springSoft }}
                  exit={{ opacity: 0, y: -6, scale: 0.98, transition: { duration: 0.12 } }}
                >
                  <D.Title className="sr-only">Search and commands</D.Title>
                  <Command label="Search and commands" loop className="flex flex-col">
                    <div className="flex items-center gap-3 border-b border-line px-4">
                      <Search className="size-[18px] text-muted" />
                      <Command.Input
                        autoFocus
                        placeholder={erp ? `Search ${v.deals.toLowerCase()}, ${v.accounts.toLowerCase()}, orders, stock or type a command…` : `Search ${v.deals.toLowerCase()}, ${v.accounts.toLowerCase()}, ${v.quotes.toLowerCase()} or type a command…`}
                        className="h-14 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-faint"
                      />
                      <Kbd>Esc</Kbd>
                    </div>
                    <Command.List className="max-h-[min(60vh,480px)] overflow-y-auto p-2">
                      <Command.Empty className="px-3 py-10 text-center text-[13px] text-muted">No matches. Try a company name, a number like 1042 or “QT/”.</Command.Empty>

                      <Command.Group heading="Quick actions" className={group}>
                        <Item value="new enquiry create" icon={<Plus />} hint={<Kbd>N</Kbd>} onSelect={run(() => useUi.getState().open({ type: "enquiry" }))}>
                          New {v.enquiry.toLowerCase()}
                        </Item>
                        <Item value="toggle theme dark light mode" icon={theme === "dark" ? <Sun /> : <Moon />} onSelect={run(() => applyTheme(theme === "dark" ? "light" : "dark"))}>
                          Switch to {theme === "dark" ? "light" : "dark"} mode
                        </Item>
                        <Item value="keyboard shortcuts help" icon={<Keyboard />} hint={<Kbd>?</Kbd>} onSelect={run(() => useUi.getState().open({ type: "shortcuts" }))}>
                          Keyboard shortcuts
                        </Item>
                      </Command.Group>

                      <Command.Group heading="Go to" className={group}>
                        {[
                          ["/", "Dashboard", LayoutDashboard, "G D"],
                          ["/today/", "Today", Sun, "G T"],
                          ["/leads/", v.enquiries, Inbox, "G E"],
                          ["/pipeline/", "Pipeline", SquareKanban, "G P"],
                          ["/quotes/", v.quotes, FileText, "G Q"],
                          ["/approvals/", "Approvals", ShieldCheck, "G A"],
                          ["/customers/", v.accounts, Building, "G C"],
                          ["/reports/", "Reports", ChartColumn, "G R"],
                          ["/products/", v.products, Package, ""],
                          ["/settings/", "Settings", Settings, ""],
                          ["/audit/", "Audit log", ScrollText, ""],
                          ...(erp
                            ? [
                                ["/operations/", "Operations overview", LayoutGrid, "G O"],
                                ["/orders/", "Sales orders", ShoppingBag, ""],
                                ["/inventory/", "Stores", Warehouse, "G S"],
                                ["/purchase/", "Purchase", PackageOpen, ""],
                                ...(erp.boms.length ? [["/production/", "Shop floor", Factory, "G F"], ["/quality/", "Quality", ClipboardCheck, ""]] : []),
                                ["/dispatch/", "Dispatch", Truck, "G X"],
                                ["/billing/", "Billing", Landmark, "G B"],
                              ]
                            : []),
                        ].map(([href, label, Icon, keys]) => {
                          const I = Icon as typeof Sun;
                          return (
                            <Item key={href as string} value={`go ${label}`} icon={<I />} hint={keys ? <span className="font-mono text-[11px]">{keys as string}</span> : <ArrowRight className="size-3.5" />} onSelect={go(href as string)}>
                              {label as string}
                            </Item>
                          );
                        })}
                      </Command.Group>

                      <Command.Group heading={v.deals} className={group}>
                        {deals.map((d) => {
                          const acct = accountOf(data, d.accountId);
                          return (
                            <Item
                              key={d.id}
                              value={`deal ${d.id} ${d.title} ${acct?.name} ${d.ref}`}
                              keywords={[String(d.ref), acct?.name ?? ""]}
                              icon={<OrgMark name={acct?.name ?? "?"} size="sm" />}
                              hint={
                                <span className="flex items-center gap-2">
                                  <span>{bp.stages[d.stage]}</span>
                                  <span className="num text-ink-2">{inr(d.value, "compact")}</span>
                                </span>
                              }
                              onSelect={run(() => openDeal(d.id))}
                            >
                              <span className="font-medium">{d.title}</span>
                              <span className="text-muted"> · {acct?.name} · #{d.ref}</span>
                            </Item>
                          );
                        })}
                      </Command.Group>

                      <Command.Group heading={v.accounts} className={group}>
                        {data.accounts.map((a) => (
                          <Item key={a.id} value={`account ${a.id} ${a.name} ${a.city}`} icon={<OrgMark name={a.name} size="sm" />} hint={a.city} onSelect={run(() => openAccount(a.id))}>
                            {a.name}
                          </Item>
                        ))}
                      </Command.Group>

                      <Command.Group heading={v.quotes} className={group}>
                        {quotes.map((q) => (
                          <Item key={q.id} value={`quote ${q.id} ${quoteLabel(q)} ${accountOf(data, q.accountId)?.name}`} icon={<FileText />} hint={q.status} onSelect={run(() => openQuote(q.id))}>
                            <span className="font-mono text-[12.5px]">{quoteLabel(q)}</span>
                            <span className="text-muted"> · {accountOf(data, q.accountId)?.name}</span>
                          </Item>
                        ))}
                      </Command.Group>

                      {erp && (
                        <Command.Group heading="Operations" className={group}>
                          <Item value="operations view 3d site model plant" icon={<Cuboid />} hint={<Kbd>V</Kbd>} onSelect={run(() => { useUi.getState().setView("ops"); router.push("/operations/"); })}>
                            Open the Operations View (site model)
                          </Item>
                          <Item value="raise purchase order buy" icon={<PackageOpen />} onSelect={run(() => useUi.getState().open({ type: "buy", itemIds: [] }))}>
                            Raise a purchase order
                          </Item>
                          <Item value="export invoices tally xml" icon={<FileCode />} onSelect={run(() => useUi.getState().open({ type: "tally" }))}>
                            Export invoices to Tally
                          </Item>
                          {[...erp.salesOrders].reverse().map((so) => (
                            <Item key={so.id} value={`order ${so.number} ${accountOf(data, so.accountId)?.name}`} icon={<ShoppingBag />} hint={so.status === "cancelled" ? "cancelled" : undefined} onSelect={run(() => openDoc(so.number))}>
                              <span className="font-mono text-[12.5px]">{so.number}</span>
                              <span className="text-muted"> · {accountOf(data, so.accountId)?.name}</span>
                            </Item>
                          ))}
                          {[...erp.workOrders].reverse().slice(0, 30).map((w) => (
                            <Item key={w.id} value={`work order ${w.number} ${erp.items.find((i) => i.id === w.itemId)?.name}`} icon={<Cog />} hint={w.status.replace("_", " ")} onSelect={run(() => openDoc(w.number))}>
                              <span className="font-mono text-[12.5px]">{w.number}</span>
                              <span className="text-muted"> · {w.qty} × {erp.items.find((i) => i.id === w.itemId)?.name}</span>
                            </Item>
                          ))}
                          {[...erp.purchaseOrders].reverse().slice(0, 30).map((p) => (
                            <Item key={p.id} value={`purchase order ${p.number} ${erp.suppliers.find((x) => x.id === p.supplierId)?.name}`} icon={<PackageOpen />} hint={p.status} onSelect={run(() => openDoc(p.number))}>
                              <span className="font-mono text-[12.5px]">{p.number}</span>
                              <span className="text-muted"> · {erp.suppliers.find((x) => x.id === p.supplierId)?.name}</span>
                            </Item>
                          ))}
                          {[...erp.shipments].reverse().slice(0, 30).map((x) => (
                            <Item key={x.id} value={`shipment ${x.number} ${x.vehicle}`} icon={<Truck />} hint={x.status} onSelect={run(() => openDoc(x.number))}>
                              <span className="font-mono text-[12.5px]">{x.number}</span>
                              {x.vehicle && <span className="text-muted"> · {x.vehicle}</span>}
                            </Item>
                          ))}
                          {[...erp.invoices].reverse().slice(0, 40).map((i) => (
                            <Item key={i.id} value={`invoice ${i.number} ${accountOf(data, i.accountId)?.name}`} icon={<ReceiptText />} onSelect={run(() => openDoc(i.number))}>
                              <span className="font-mono text-[12.5px]">{i.number}</span>
                              <span className="text-muted"> · {accountOf(data, i.accountId)?.name}</span>
                            </Item>
                          ))}
                          {erp.items.filter((i) => i.kind !== "service").map((i) => (
                            <Item key={i.id} value={`item stock ${i.code} ${i.name} ${i.category}`} icon={<Boxes />} hint={i.code} onSelect={run(() => openItem(i.code))}>
                              {i.name}
                            </Item>
                          ))}
                        </Command.Group>
                      )}

                      <Command.Group heading="Act as" className={group}>
                        {data.users.map((u) => (
                          <Item
                            key={u.id}
                            value={`act as role ${u.name} ${ROLE_LABEL[u.role]}`}
                            icon={<UserRound />}
                            hint={ROLE_LABEL[u.role]}
                            onSelect={run(() => {
                              useCrm.getState().setActor(u.id);
                              useUi.getState().push({ kind: "info", title: `Now acting as ${u.first}`, detail: `${ROLE_LABEL[u.role]} permissions apply.`, duration: 3500 });
                            })}
                          >
                            {u.name}
                          </Item>
                        ))}
                      </Command.Group>

                      <Command.Group heading="Workspace" className={group}>
                        <Item value="switch industry blueprint" icon={<Repeat />} onSelect={go("/settings/#industry")}>
                          Switch industry
                        </Item>
                        <Item value="reset demo data" icon={<RotateCcw />} onSelect={run(() => useUi.getState().open({ type: "reset" }))}>
                          Reset demo data
                        </Item>
                      </Command.Group>
                    </Command.List>
                    <div className="flex items-center gap-4 border-t border-line bg-surface-2/60 px-4 py-2 text-[11.5px] text-muted">
                      <span className="flex items-center gap-1.5">
                        <Kbd>↑</Kbd>
                        <Kbd>↓</Kbd> move
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Kbd>↵</Kbd> open
                      </span>
                      <span className="ml-auto">{data.deals.length + data.accounts.length + quotes.length} records searchable</span>
                    </div>
                  </Command>
                </motion.div>
              </D.Content>
            </div>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}
