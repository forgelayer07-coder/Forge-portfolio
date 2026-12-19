import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export const inputCls =
  "h-9 w-full rounded-[10px] border border-line-2 bg-surface px-3 text-[13.5px] text-ink placeholder:text-faint shadow-xs outline-none " +
  "transition-[border-color,box-shadow] focus:border-accent focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--brand)_40%,transparent)] " +
  "aria-[invalid=true]:border-danger disabled:bg-surface-2 disabled:text-muted";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(inputCls, className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputCls, "h-auto min-h-[76px] py-2 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select
      className={cn(inputCls, "select-chevron appearance-none pr-8", className)}
      {...rest}
    >
      {children}
    </select>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
  optional,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="flex items-baseline justify-between text-[12.5px] font-medium text-ink-2">
        <span>{label}</span>
        {optional && <span className="text-[11.5px] font-normal text-muted">Optional</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[12px] text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-line-2 bg-surface px-1 font-sans text-[10.5px] font-medium text-muted shadow-xs",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
