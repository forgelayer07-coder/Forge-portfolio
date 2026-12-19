import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const VARIANT = {
  primary:
    "bg-brand text-on-brand shadow-[inset_0_1px_0_rgb(255_255_255/.5),0_0_0_1px_rgb(78_122_0/.28),0_1px_2px_rgb(15_23_32/.12)] hover:bg-brand-2 hover:shadow-brand",
  secondary: "bg-surface text-ink border border-line-2 shadow-xs hover:bg-surface-2 hover:border-faint/70",
  ghost: "text-ink-2 hover:bg-surface-3 hover:text-ink",
  danger: "bg-danger text-white shadow-xs hover:brightness-110",
  ink: "bg-ink text-surface shadow-xs hover:opacity-90",
  soft: "bg-accent-soft text-accent hover:brightness-[.97]",
} as const;

const SIZE = {
  xs: "h-7 px-2.5 text-[12px] rounded-md gap-1.5 [&_svg]:size-3.5",
  sm: "h-8 px-3 text-[13px] rounded-lg gap-1.5 [&_svg]:size-4",
  md: "h-9 px-3.5 text-[13.5px] rounded-[10px] gap-2 [&_svg]:size-4",
  lg: "h-11 px-5 text-[15px] rounded-xl gap-2 [&_svg]:size-[18px]",
  icon: "size-9 rounded-[10px] [&_svg]:size-[18px]",
  "icon-sm": "size-8 rounded-lg [&_svg]:size-4",
  "icon-xs": "size-7 rounded-md [&_svg]:size-3.5",
} as const;

export type ButtonVariant = keyof typeof VARIANT;

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...rest
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: keyof typeof SIZE }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap select-none",
        "transition-[background-color,box-shadow,color,border-color,transform,opacity] duration-150 ease-out active:scale-[.97]",
        "disabled:pointer-events-none disabled:opacity-45 [&_svg]:shrink-0",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    />
  );
}
