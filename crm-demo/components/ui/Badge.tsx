import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "neutral" | "info" | "ok" | "warn" | "danger" | "violet" | "accent" | "brand" | "hold" | "reserved";

const TONE: Record<Tone, string> = {
  neutral: "bg-surface-3 text-ink-2",
  info: "bg-info-soft text-info",
  ok: "bg-accent-soft text-accent",
  accent: "bg-accent-soft text-accent",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  violet: "bg-violet-soft text-violet",
  brand: "bg-brand text-on-brand",
  hold: "bg-hold-soft text-hold",
  reserved: "bg-reserved-soft text-reserved",
};

export function Badge({
  tone = "neutral",
  dot,
  icon,
  children,
  className,
  title,
}: {
  tone?: Tone;
  dot?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-[11.5px] leading-none font-medium whitespace-nowrap [&_svg]:size-3",
        TONE[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {icon}
      {children}
    </span>
  );
}
