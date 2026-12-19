import { cn } from "@/lib/cn";
import type { User } from "@/domain/types";

const SIZE = {
  xs: "size-5 text-[9px]",
  sm: "size-6 text-[10px]",
  md: "size-8 text-[11.5px]",
  lg: "size-10 text-[13px]",
  xl: "size-12 text-[15px]",
} as const;

/** Person avatar. Colour follows the person (their fixed slot), never their position in a list. */
export function Avatar({
  user,
  size = "sm",
  ring,
  className,
}: {
  user: Pick<User, "initials" | "name" | "hue">;
  size?: keyof typeof SIZE;
  ring?: boolean;
  className?: string;
}) {
  const c = `var(--cat-${user.hue})`;
  return (
    <span
      title={user.name}
      aria-label={user.name}
      role="img"
      className={cn("inline-grid shrink-0 place-items-center rounded-full font-semibold text-ink select-none", SIZE[size], className)}
      style={{
        background: `color-mix(in oklab, ${c} 22%, var(--surface))`,
        boxShadow: `${ring ? "0 0 0 2px var(--surface), " : ""}inset 0 0 0 1px color-mix(in oklab, ${c} 45%, transparent)`,
      }}
    >
      {user.initials}
    </span>
  );
}

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};

export const initialsOf = (name: string) =>
  name
    .replace(/[^A-Za-z& ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && w !== "&" && !/^(and|of|the|family)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

/** Company / customer mark: a soft square with initials. */
export function OrgMark({ name, size = "md", className }: { name: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const c = `var(--cat-${hash(name) % 6})`;
  const s = { sm: "size-7 rounded-lg text-[10.5px]", md: "size-9 rounded-[10px] text-[12px]", lg: "size-12 rounded-xl text-[15px]" }[size];
  return (
    <span
      aria-hidden
      className={cn("inline-grid shrink-0 place-items-center font-semibold tracking-tight text-ink select-none", s, className)}
      style={{
        background: `linear-gradient(135deg, color-mix(in oklab, ${c} 26%, var(--surface)), color-mix(in oklab, ${c} 12%, var(--surface)))`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${c} 35%, transparent)`,
      }}
    >
      {initialsOf(name)}
    </span>
  );
}
