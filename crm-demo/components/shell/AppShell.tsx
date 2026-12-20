"use client";
import * as D from "@radix-ui/react-dialog";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ClipboardCheck, Factory, Inbox, Landmark, LayoutDashboard, LayoutGrid, PackageOpen, Plus, Search, ShoppingBag, SquareKanban, Sun, Warehouse } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { isTyping, useHydrated } from "@/lib/hooks";
import { EASE_OUT, springSoft } from "@/lib/motion";
import { isOpsRole } from "@/domain/policy";
import { useActor, useBlueprint, useCrm } from "@/store/crm";
import { savedView, useUi } from "@/store/ui";
import { zoneOfPath } from "../ops/bits";
import dynamic from "next/dynamic";
import { DialogHost } from "../features/DialogHost";
import { DrawerHost } from "../features/DrawerHost";
import { IndustryLink } from "../features/IndustryLink";
import { Onboarding } from "../features/Onboarding";
import { Burst } from "../ui/Burst";
import { Skeleton } from "../ui/Bits";
import { TipProvider } from "../ui/Menu";
import { Toaster } from "../ui/Toaster";
import { CommandPalette } from "./CommandPalette";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

/** Same silhouette as the app, shown on the server render and the first client frame. */
function BootSkeleton() {
  return (
    <div className="canvas flex min-h-dvh">
      <div className="sidebar-glow hidden h-dvh w-[76px] shrink-0 md:block lg:w-[248px]" />
      <div className="flex-1">
        <div className="h-16 border-b border-line/70" />
        <div className="mx-auto max-w-[1480px] space-y-4 px-4 pt-6 sm:px-6 lg:px-8">
          <Skeleton className="h-36 rounded-2xl" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

function NavDrawer() {
  const open = useUi((s) => s.navOpen);
  const setNav = useUi((s) => s.setNav);
  return (
    <D.Root open={open} onOpenChange={setNav}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-40 bg-[rgb(10_15_20/.4)] backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </D.Overlay>
            <D.Content asChild forceMount aria-describedby={undefined}>
              <motion.div className="fixed inset-y-0 left-0 z-50 shadow-pop outline-none" initial={{ x: -280 }} animate={{ x: 0, transition: springSoft }} exit={{ x: -280, transition: { duration: 0.18 } }}>
                <D.Title className="sr-only">Menu</D.Title>
                <Sidebar mobile onNavigate={() => setNav(false)} />
              </motion.div>
            </D.Content>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}

const ROLE_ZONE = {
  store: { href: "/inventory/", label: "Stores", icon: Warehouse },
  purchase: { href: "/purchase/", label: "Purchase", icon: PackageOpen },
  production: { href: "/production/", label: "Floor", icon: Factory },
  qc: { href: "/quality/", label: "Quality", icon: ClipboardCheck },
  accounts: { href: "/billing/", label: "Billing", icon: Landmark },
} as const;

function MobileNav() {
  const pathname = usePathname();
  const v = useBlueprint().vocab;
  const actor = useActor();
  const hasErp = useCrm((s) => !!s.data?.erp);
  const ops = isOpsRole(actor.role) && hasErp;
  const items = ops
    ? [
        { href: "/operations/", label: "Site", icon: LayoutGrid },
        { href: "/today/", label: "Today", icon: Sun },
        { href: "/orders/", label: "Orders", icon: ShoppingBag },
        ROLE_ZONE[actor.role as keyof typeof ROLE_ZONE],
      ]
    : [
        { href: "/", label: "Home", icon: LayoutDashboard },
        { href: "/today/", label: "Today", icon: Sun },
        { href: "/pipeline/", label: "Pipeline", icon: SquareKanban },
        { href: "/leads/", label: v.enquiries.split(" ").slice(-1)[0], icon: Inbox },
      ];
  const on = (h: string) => (h === "/" ? pathname === "/" : pathname.startsWith(h.slice(0, -1)));
  return (
    <nav aria-label="Quick" className="glass fixed inset-x-0 bottom-0 z-30 border-t border-line/80 pb-[env(safe-area-inset-bottom)] sm:hidden">
      <ul className="grid h-[62px] grid-cols-5 items-center">
        {items.slice(0, 2).map((it) => (
          <MobileItem key={it.href} {...it} active={on(it.href)} />
        ))}
        <li className="grid place-items-center">
          <button
            onClick={() => (ops ? useUi.getState().setPalette(true) : useUi.getState().open({ type: "enquiry" }))}
            aria-label={ops ? "Search and act" : `New ${v.enquiry.toLowerCase()}`}
            className="grid size-12 -translate-y-3 place-items-center rounded-2xl bg-brand text-on-brand shadow-brand transition active:scale-95"
          >
            {ops ? <Search className="size-6" strokeWidth={2.4} /> : <Plus className="size-6" strokeWidth={2.4} />}
          </button>
        </li>
        {items.slice(2).map((it) => (
          <MobileItem key={it.href} {...it} active={on(it.href)} />
        ))}
      </ul>
    </nav>
  );
}

function MobileItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Sun | typeof Warehouse; active: boolean }) {
  return (
    <li>
      <Link href={href} className={cn("flex flex-col items-center gap-1 text-[10.5px] font-medium", active ? "text-ink" : "text-muted")}>
        <Icon className={cn("size-5", active && "text-accent")} />
        {label}
      </Link>
    </li>
  );
}

/** Global shortcuts: Ctrl/⌘K palette, N new enquiry, V view, ? help, G then D/T/E/P/Q/A/C/R (CRM) or O/S/F/X/B (operations) to jump. */
function useShortcuts() {
  const router = useRouter();
  useEffect(() => {
    let g = 0;
    const jump: Record<string, string> = {
      d: "/", t: "/today/", e: "/leads/", p: "/pipeline/", q: "/quotes/", a: "/approvals/", c: "/customers/", r: "/reports/",
      o: "/operations/", s: "/inventory/", f: "/production/", x: "/dispatch/", b: "/billing/",
    };
    const onKey = (e: KeyboardEvent) => {
      const ui = useUi.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ui.setPalette(!ui.palette);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e) || ui.dialog || ui.palette) return;
      if (document.querySelector("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (g && Date.now() - g < 1200 && jump[k]) {
        e.preventDefault();
        g = 0;
        router.push(jump[k]);
        return;
      }
      g = 0;
      if (k === "g") g = Date.now();
      else if (k === "n") {
        e.preventDefault();
        ui.open({ type: "enquiry" });
      } else if (k === "v" && zoneOfPath(window.location.pathname) && useCrm.getState().data?.erp) {
        e.preventDefault();
        ui.setView(ui.view === "ops" ? "work" : "ops");
      } else if (e.key === "?") {
        e.preventDefault();
        ui.open({ type: "shortcuts" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
}

// the site model loads only when someone switches to it (it pulls in the 3D chunk on capable devices)
const OperationsView = dynamic(() => import("../ops/OperationsView").then((m) => m.OperationsView), { ssr: false, loading: () => <div className="-mx-3 -mt-5 h-[calc(100dvh-64px)] bg-[var(--site-ground)] sm:-mx-6 lg:-mx-8" /> });

/** Operations pages show the site model (Operations View) or the dense pages (Workspace); CRM pages are unchanged. */
function Content({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const view = useUi((s) => s.view);
  const hasErp = useCrm((s) => !!s.data?.erp);
  const zone = zoneOfPath(pathname);
  const journey = pathname.startsWith("/dispatch") && params.has("ship");
  if (hasErp && zone && view === "ops" && !journey) return <OperationsView zone={zone} />;
  return (
    <motion.div key={pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: EASE_OUT }}>
      {children}
    </motion.div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  useShortcuts();
  useEffect(() => {
    const t = window.setInterval(() => useUi.getState().tick(), 30_000);
    // view: a deep link (?view=ops|work) wins, then the visitor's last choice; first visits start in Operations View
    const q = new URLSearchParams(window.location.search).get("view");
    const v = q === "ops" || q === "work" ? q : savedView();
    if (v) useUi.getState().setView(v);
    return () => window.clearInterval(t);
  }, []);
  return (
    <TipProvider delayDuration={250}>
      <div className="canvas flex min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-surface">
          Skip to content
        </a>
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main id="main" className="mx-auto w-full max-w-[1480px] flex-1 px-3 pt-5 pb-28 sm:px-6 sm:pb-12 lg:px-8">
            <Suspense fallback={children}>
              <Content>{children}</Content>
            </Suspense>
          </main>
        </div>
      </div>
      <MobileNav />
      <NavDrawer />
      <Suspense fallback={null}>
        <DrawerHost />
        <IndustryLink />
      </Suspense>
      <DialogHost />
      <CommandPalette />
      <Toaster />
      <Burst />
    </TipProvider>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const hasData = useCrm((s) => s.data !== null);
  if (!hydrated) return <BootSkeleton />;
  return (
    <MotionConfig reducedMotion="user">
      {hasData ? (
        <Frame>{children}</Frame>
      ) : (
        <Suspense fallback={<BootSkeleton />}>
          <Onboarding />
        </Suspense>
      )}
    </MotionConfig>
  );
}
