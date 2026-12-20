"use client";
import { AnimatePresence, motion } from "motion/react";
import { Bell, CheckCheck, Cuboid, LayoutList, Menu as MenuIcon, Moon, Plus, Search, Sun } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ago } from "@/domain/dates";
import { alertsFor } from "@/domain/selectors";
import { cn } from "@/lib/cn";
import { useNav, useTheme } from "@/lib/hooks";
import { applyTheme } from "@/lib/theme";
import { isOpsRole } from "@/domain/policy";
import { useActor, useBlueprint, useCrm, useData } from "@/store/crm";
import { useNow, useUi } from "@/store/ui";
import { zoneOfPath } from "../ops/bits";
import { Segmented } from "../ui/Bits";
import { Button } from "../ui/Button";
import { Kbd } from "../ui/Field";
import { Popover, PopoverContent, PopoverTrigger, Tip } from "../ui/Menu";

const TONE_DOT = { violet: "bg-violet", warn: "bg-warn", danger: "bg-danger", info: "bg-info", ok: "bg-[var(--viz-1)]" } as const;

function Notifications() {
  const data = useData();
  const actor = useActor();
  const now = useNow();
  const bp = useBlueprint();
  const router = useRouter();
  const { openDeal, openQuote } = useNav();
  const [open, setOpen] = useState(false);
  const alerts = useMemo(() => alertsFor(data, actor, now, bp), [data, actor, now, bp]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tip label="Notifications">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Notifications (${alerts.length})`} className="relative">
            <Bell />
            {alerts.length > 0 && (
              <span className="num absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9.5px] font-bold text-white ring-2 ring-surface">
                {alerts.length > 9 ? "9+" : alerts.length}
              </span>
            )}
          </Button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-[13.5px] font-semibold">Notifications</p>
          <span className="text-[12px] text-muted">For {actor.first}</span>
        </div>
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <span className="grid size-10 place-items-center rounded-2xl bg-accent-soft text-accent">
              <CheckCheck className="size-5" />
            </span>
            <p className="text-[13px] font-medium">You&apos;re all caught up</p>
          </div>
        ) : (
          <ul className="max-h-[420px] overflow-y-auto p-1.5">
            {alerts.map((a) => (
              <li key={a.id}>
                <button
                  className="flex w-full gap-3 rounded-xl p-2.5 text-left transition hover:bg-surface-3"
                  onClick={() => {
                    setOpen(false);
                    if (a.quoteId && !a.href) openQuote(a.quoteId);
                    else if (a.dealId) openDeal(a.dealId);
                    else if (a.href) router.push(a.href);
                  }}
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE_DOT[a.tone])} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-ink">{a.title}</span>
                    <span className="block truncate text-[12px] text-muted">{a.detail}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-faint">{ago(a.at, now)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

function ThemeToggle() {
  const theme = useTheme();
  const dark = theme === "dark";
  return (
    <Tip label={dark ? "Light mode" : "Dark mode"}>
      <Button variant="ghost" size="icon" onClick={() => applyTheme(dark ? "light" : "dark")} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={theme} initial={{ rotate: -60, opacity: 0, scale: 0.6 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} exit={{ rotate: 60, opacity: 0, scale: 0.6 }} transition={{ duration: 0.18 }} className="grid">
            {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </motion.span>
        </AnimatePresence>
      </Button>
    </Tip>
  );
}

/** Operations View | Workspace (UI plan v2 §11): same data, one key apart */
function ViewToggle() {
  const pathname = usePathname();
  const view = useUi((s) => s.view);
  const hasErp = useCrm((s) => !!s.data?.erp);
  if (!hasErp || !zoneOfPath(pathname)) return null;
  return (
    <Tip label="Switch view (V)">
      <span>
        <Segmented
          id="view-toggle"
          value={view}
          onChange={(v) => useUi.getState().setView(v)}
          options={[
            { value: "ops", label: <><Cuboid /> <span className="hidden md:inline">Operations</span></> },
            { value: "work", label: <><LayoutList /> <span className="hidden md:inline">Workspace</span></> },
          ]}
        />
      </span>
    </Tip>
  );
}

export function Topbar() {
  const bp = useBlueprint();
  const actor = useActor();
  const opsRole = isOpsRole(actor.role);
  const v = bp.vocab;
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
  return (
    <header className="glass sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line/70 px-3 sm:gap-3 sm:px-6 lg:px-8">
      <Button variant="ghost" size="icon" className="md:hidden" onClick={() => useUi.getState().setNav(true)} aria-label="Open menu">
        <MenuIcon />
      </Button>
      <button
        onClick={() => useUi.getState().setPalette(true)}
        className="group flex h-10 max-w-[560px] min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-line bg-surface/80 px-3 text-[13.5px] text-muted shadow-xs transition hover:border-line-2 hover:bg-surface"
        aria-label="Search and commands"
      >
        <Search className="size-4 shrink-0 transition group-hover:text-ink" />
        <span className="min-w-0 flex-1 truncate text-left">
          <span className="sm:hidden">Search</span>
          <span className="hidden sm:inline">
            Search {v.deals.toLowerCase()}, {v.accounts.toLowerCase()}, {v.quotes.toLowerCase()}…
          </span>
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          <Kbd>{mac ? "⌘" : "Ctrl"}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <ViewToggle />
        <span className="mr-1 hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-muted 2xl:inline-flex">
          <span className="size-1.5 animate-pulse rounded-full bg-[var(--viz-1)]" aria-hidden />
          Demo · fictional data
        </span>
        <Button variant="primary" onClick={() => useUi.getState().open({ type: "enquiry" })} className={cn("max-sm:size-9 max-sm:px-0", opsRole && "hidden")}>
          <Plus strokeWidth={2.4} />
          <span className="hidden sm:inline">New {v.enquiry.toLowerCase()}</span>
        </Button>
        <Notifications />
        <ThemeToggle />
      </div>
    </header>
  );
}
