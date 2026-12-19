"use client";
import * as M from "@radix-ui/react-dropdown-menu";
import * as T from "@radix-ui/react-tooltip";
import * as P from "@radix-ui/react-popover";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;

export function MenuContent({ className, align = "end", ...rest }: ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        align={align}
        sideOffset={6}
        collisionPadding={10}
        className={cn("pop-in z-[60] min-w-[200px] rounded-xl border border-line bg-surface p-1 shadow-pop outline-none", className)}
        {...rest}
      />
    </M.Portal>
  );
}

export function MenuItem({
  className,
  icon,
  children,
  hint,
  danger,
  ...rest
}: ComponentProps<typeof M.Item> & { icon?: ReactNode; hint?: ReactNode; danger?: boolean }) {
  return (
    <M.Item
      className={cn(
        "flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-surface-3 [&_svg]:size-4 [&_svg]:text-muted",
        danger && "text-danger [&_svg]:text-danger",
        className,
      )}
      {...rest}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="text-[11.5px] text-muted">{hint}</span>}
    </M.Item>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <M.Label className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">{children}</M.Label>;
}
export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-line" />;

export function Tip({ label, children, side = "top" }: { label: ReactNode; children: ReactNode; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <T.Root delayDuration={250}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className="pop-in z-[70] max-w-[260px] rounded-lg bg-ink px-2.5 py-1.5 text-[12px] leading-snug text-surface shadow-pop"
        >
          {label}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
export const TipProvider = T.Provider;

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export function PopoverContent({ className, align = "start", ...rest }: ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content
        align={align}
        sideOffset={6}
        collisionPadding={10}
        className={cn("pop-in z-[60] rounded-xl border border-line bg-surface shadow-pop outline-none", className)}
        {...rest}
      />
    </P.Portal>
  );
}
