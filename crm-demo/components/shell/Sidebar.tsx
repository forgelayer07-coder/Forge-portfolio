"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  Building, ChartColumn, ChevronsUpDown, ClipboardCheck, ExternalLink, Factory, FileText, Inbox, Landmark, LayoutDashboard, LayoutGrid,
  Package, PackageOpen, RotateCcw, ScrollText, Settings, ShieldCheck, ShoppingBag, SquareKanban, Sun, Repeat, Check, Truck, Warehouse,
} from "lucide-react";
import { useMemo } from "react";
import { DISCOUNT_LIMIT, ROLE_LABEL, ROLE_SUMMARY, isOpsRole, isSeller } from "@/domain/policy";
import { approvalsFor, todayFor } from "@/domain/selectors";
import { erpOf } from "@/domain/erp/config";
import { dispatchQueues, opsKpis, opsTasksFor, productionBoard, qcRows } from "@/domain/erp/selectors";
import { WEBSITE_URL } from "@/lib/config";
import { INDUSTRY_ICON } from "@/lib/icons";
import { cn } from "@/lib/cn";
import { spring } from "@/lib/motion";
import { useActor, useBlueprint, useCrm, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { Avatar } from "../ui/Avatar";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Tip } from "../ui/Menu";

function Logo({ compact, erp }: { compact?: boolean; erp?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#151E25" />
        <path d="M16 3.5 27 9.9v12.2L16 28.5 5 22.1V9.9z" fill="none" stroke="#F2F3F0" strokeWidth="2" />
        <path d="M9.5 13.6 16 9.9l6.5 3.7M9.5 18.4l6.5 3.7 6.5-3.7" fill="none" stroke="#D6FF5F" strokeWidth="2" strokeLinecap="round" />
        <circle cx="16" cy="16" r="2.2" fill="#D6FF5F" />
      </svg>
      <div className={cn("min-w-0 leading-none", compact && "lg:block hidden")}>
        <div className="display text-[15px] font-semibold text-nav-ink">
          ForgeLayer <span className="text-brand">{erp ? "CRM + ERP" : "CRM"}</span>
        </div>
        <div className="mt-1 text-[10.5px] font-medium tracking-[0.08em] text-nav-muted uppercase">Live demo</div>
      </div>
    </div>
  );
}

export function Sidebar({ mobile, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const data = useData();
  const actor = useActor();
  const bp = useBlueprint();
  const now = useNow();
  const setActor = useCrm((s) => s.setActor);
  const v = bp.vocab;
  const IndustryIcon = INDUSTRY_ICON[bp.id];

  const cfg = erpOf(data.workspace.industry);
  const counts = useMemo(() => {
    const t = todayFor(data, actor, now);
    const ops = data.erp ? opsTasksFor(data, actor, now) : [];
    const k = data.erp ? opsKpis(data, now) : null;
    const q = data.erp ? dispatchQueues(data, now) : null;
    const board = data.erp && cfg?.make ? productionBoard(data, now) : null;
    return {
      today: t.overdue.length + t.today.length + ops.length,
      leads: data.deals.filter((d) => d.stage === "new").length,
      approvals: approvalsFor(data, actor).length + (actor.role === "owner" && k ? k.approvals : 0),
      late: k?.late ?? 0,
      short: k?.shortages ?? 0,
      receive: ops.filter((x) => x.id.startsWith("receive:")).length,
      buy: ops.filter((x) => x.id.startsWith("buy:")).length,
      floor: board ? board.ready.length : 0,
      qc: data.erp && cfg?.make ? qcRows(data).pending.length : 0,
      packed: q?.packed.length ?? 0,
      overdue: k?.overdueCount ?? 0,
    };
  }, [data, actor, now, cfg]);
  const mine = (roles: string[]) => roles.includes(actor.role);

  const groups = [
    { label: "Home", items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/today/", label: "Today", icon: Sun, badge: counts.today },
    ] },
    { label: "Sell", items: [
      { href: "/leads/", label: v.enquiries, icon: Inbox, badge: counts.leads },
      { href: "/pipeline/", label: "Pipeline", icon: SquareKanban },
      { href: "/quotes/", label: v.quotes, icon: FileText },
      { href: "/approvals/", label: "Approvals", icon: ShieldCheck, badge: counts.approvals, hot: counts.approvals > 0 },
    ] },
    { label: "Relationships", items: [{ href: "/customers/", label: v.accounts, icon: Building }] },
    ...(data.erp && cfg
      ? [
          {
            label: "Operations",
            items: [
              { href: "/operations/", label: "Overview", icon: LayoutGrid },
              { href: "/orders/", label: "Sales orders", icon: ShoppingBag, badge: counts.late, hot: counts.late > 0 && mine(["owner", "manager"]) },
              { href: "/inventory/", label: "Stores", icon: Warehouse, badge: counts.short + counts.receive, hot: counts.receive > 0 && mine(["store"]) },
              { href: "/purchase/", label: "Purchase", icon: PackageOpen, badge: counts.buy, hot: counts.buy > 0 && mine(["purchase"]) },
              ...(cfg.make
                ? [
                    { href: "/production/", label: "Shop floor", icon: Factory, badge: counts.floor, hot: counts.floor > 0 && mine(["production"]) },
                    { href: "/quality/", label: "Quality", icon: ClipboardCheck, badge: counts.qc, hot: counts.qc > 0 && mine(["qc"]) },
                  ]
                : []),
              { href: "/dispatch/", label: "Dispatch", icon: Truck, badge: counts.packed, hot: counts.packed > 0 && mine(["accounts"]) },
              { href: "/billing/", label: "Billing", icon: Landmark, badge: counts.overdue, hot: counts.overdue > 0 && mine(["accounts"]) },
            ],
          },
        ]
      : []),
    { label: "Insight", items: [{ href: "/reports/", label: "Reports", icon: ChartColumn }] },
    { label: "Admin", items: [
      { href: "/products/", label: v.products, icon: Package },
      { href: "/settings/", label: "Settings", icon: Settings },
      { href: "/audit/", label: "Audit log", icon: ScrollText },
    ] },
  ];
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href.replace(/\/$/, "")));
  const compact = !mobile;

  return (
    <nav
      aria-label="Main"
      className={cn(
        "sidebar-glow flex flex-col text-nav-ink",
        mobile ? "h-full w-[272px]" : "sticky top-0 hidden h-dvh w-[76px] shrink-0 md:flex lg:w-[248px]",
      )}
    >
      <div className={cn("flex h-16 items-center px-4", compact && "justify-center lg:justify-start lg:px-5")}>
        <Link href="/" onClick={onNavigate} aria-label="ForgeLayer CRM home">
          <Logo compact={compact} erp={!!data.erp} />
        </Link>
      </div>

      {/* workspace */}
      <div className={cn("px-3 pb-2", compact && "hidden lg:block")}>
        <Menu>
          <MenuTrigger asChild>
            <button className="group flex w-full items-center gap-2.5 rounded-xl border border-nav-line bg-white/[0.03] p-2 text-left transition hover:bg-white/[0.06]">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
                <IndustryIcon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-nav-ink">{bp.company.short}</span>
                <span className="block truncate text-[11px] text-nav-muted">{bp.name} · demo data</span>
              </span>
              <ChevronsUpDown className="size-4 text-nav-muted" />
            </button>
          </MenuTrigger>
          <MenuContent align="start" className="w-[248px]">
            <MenuLabel>Demo workspace</MenuLabel>
            <MenuItem
              icon={<Repeat />}
              onSelect={() => {
                onNavigate?.();
                router.push("/settings/#industry");
              }}
            >
              Switch industry
            </MenuItem>
            <MenuItem icon={<RotateCcw />} onSelect={() => useUi.getState().open({ type: "reset" })}>Reset demo data</MenuItem>
            <MenuSeparator />
            <MenuItem icon={<ExternalLink />} onSelect={() => window.location.assign(WEBSITE_URL)}>
              Back to the ForgeLayer website
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {groups.map((g) => (
          <div key={g.label} className="mt-3 first:mt-1">
            <div className={cn("mb-1 px-2.5 text-[10.5px] font-semibold tracking-[0.09em] text-nav-muted/80 uppercase", compact && "hidden lg:block")}>{g.label}</div>
            {compact && <div className="mx-auto mb-1 h-px w-6 bg-nav-line lg:hidden" />}
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const on = active(it.href);
                const Icon = it.icon;
                const badge = "badge" in it ? it.badge : 0;
                const link = (
                  <Link
                    href={it.href}
                    onClick={onNavigate}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "group relative flex h-9 items-center gap-3 rounded-[10px] px-2.5 text-[13.5px] font-medium transition-colors",
                      compact && "justify-center lg:justify-start",
                      on ? "text-white" : "text-nav-ink/75 hover:bg-white/[0.04] hover:text-white",
                    )}
                  >
                    {on && (
                      <motion.span layoutId={mobile ? "nav-active-m" : "nav-active"} className="absolute inset-0 rounded-[10px] bg-white/[0.07] shadow-[inset_0_0_0_1px_rgb(255_255_255/.06)]" transition={spring}>
                        <span className="absolute top-2 bottom-2 -left-3 w-[3px] rounded-r-full bg-brand shadow-[0_0_12px_rgb(214_255_95/.8)]" />
                      </motion.span>
                    )}
                    <Icon className={cn("relative size-[18px] shrink-0 transition-colors", on ? "text-brand" : "text-nav-muted group-hover:text-nav-ink")} />
                    <span className={cn("relative min-w-0 flex-1 truncate", compact && "hidden lg:block")}>{it.label}</span>
                    {badge ? (
                      <span
                        className={cn(
                          "num relative grid h-[18px] min-w-[18px] place-items-center rounded-full px-1.5 text-[10.5px] font-semibold",
                          compact && "absolute top-0.5 right-1 h-4 min-w-4 px-1 lg:static lg:h-[18px] lg:min-w-[18px] lg:px-1.5",
                          "hot" in it && it.hot ? "bg-brand text-on-brand" : "bg-white/10 text-nav-ink",
                        )}
                      >
                        {badge}
                      </span>
                    ) : null}
                  </Link>
                );
                return <li key={it.href}>{compact ? <Tip label={it.label} side="right">{link}</Tip> : link}</li>;
              })}
            </ul>
          </div>
        ))}
      </div>

      {/* acting as */}
      <div className="border-t border-nav-line p-3">
        <Menu>
          <MenuTrigger asChild>
            <button className={cn("flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-white/[0.05]", compact && "justify-center lg:justify-start")} aria-label="Switch role (acting as)">
              <Avatar user={actor} size="md" />
              <span className={cn("min-w-0 flex-1", compact && "hidden lg:block")}>
                <span className="block text-[10.5px] font-medium tracking-[0.06em] text-nav-muted uppercase">Acting as</span>
                <span className="block truncate text-[13px] font-semibold text-nav-ink">{actor.name}</span>
                <span className="block truncate text-[11.5px] text-nav-muted">{ROLE_LABEL[actor.role]}</span>
              </span>
              <ChevronsUpDown className={cn("size-4 text-nav-muted", compact && "hidden lg:block")} />
            </button>
          </MenuTrigger>
          <MenuContent align="start" side="top" className="max-h-[min(560px,80dvh)] w-[300px] overflow-y-auto">
            {[
              { label: "Sales team", people: data.users.filter((u) => !isOpsRole(u.role)) },
              { label: "Operations team", people: data.users.filter((u) => isOpsRole(u.role)) },
            ]
              .filter((g) => g.people.length)
              .map((g) => (
                <div key={g.label}>
                  <MenuLabel>{g.label}</MenuLabel>
                  {g.people.map((u) => (
                    <MenuItem
                      key={u.id}
                      className="h-auto py-2"
                      onSelect={() => {
                        setActor(u.id);
                        useUi.getState().push({ kind: "info", title: `Now acting as ${u.first}`, detail: `${ROLE_LABEL[u.role]}: ${ROLE_SUMMARY[u.role]}.`, duration: 4000 });
                      }}
                      icon={<Avatar user={u} size="sm" />}
                      hint={u.id === actor.id ? <Check className="size-4 text-accent" /> : undefined}
                    >
                      <span className="block truncate font-medium">{u.name}</span>
                      <span className="block truncate text-[11.5px] text-muted">
                        {ROLE_LABEL[u.role]}
                        {isSeller(u) && ` · up to ${DISCOUNT_LIMIT[u.role]}%`}
                      </span>
                    </MenuItem>
                  ))}
                </div>
              ))}
          </MenuContent>
        </Menu>
      </div>
    </nav>
  );
}
