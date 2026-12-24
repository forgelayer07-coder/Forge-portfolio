"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/Brand";
import { Icon } from "@/components/Icon";
import { MOBILE_NAV, NAV, waLink } from "@/content/site";

const sectionOf = (href: string) => href.split("#")[1] ?? "";

/** Nav: hides on scroll down, returns on scroll up; the menu becomes a sheet below 1060px (prototype). */
export function Nav() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");
  const [prevPath, setPrevPath] = useState(pathname);
  const navRef = useRef<HTMLElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef(false);

  // Close the sheet on route change (adjust-state-during-render pattern).
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setOpen(false);
    setActive("");
  }

  useEffect(() => {
    openRef.current = open;
    if (open) navRef.current?.classList.remove("hide");
  }, [open]);

  // Scrolled border + hide on scroll down / show on scroll up.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    let last = scrollY;
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = scrollY;
      nav.classList.toggle("scrolled", y > 8);
      if (openRef.current || y < last - 1) nav.classList.remove("hide");
      else if (y > last + 1 && y > 160) nav.classList.add("hide");
      last = y;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Active link: the homepage section in the middle of the viewport.
  useEffect(() => {
    if (!isHome) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    NAV.forEach((l) => {
      const el = document.getElementById(sectionOf(l.href));
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [isHome]);

  // Escape closes the sheet and returns focus to the menu button.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btnRef.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  const current = (href: string) => {
    const id = sectionOf(href);
    if (isHome) return active === id;
    if (id === "solutions") return pathname.startsWith("/solutions/");
    if (id === "demos") return pathname.startsWith("/demos") || pathname.startsWith("/work/");
    return false;
  };

  return (
    <>
      <header className="nav" id="nav" ref={navRef}>
        <div className="wrap nav-in">
          <Brand href={isHome ? "#top" : "/"} />
          <nav className="links" aria-label="Primary">
            {NAV.map((l) => (
              <a key={l.href} href={l.href} aria-current={current(l.href) ? "true" : undefined}>
                {l.label}
              </a>
            ))}
          </nav>
          <div className="nav-cta">
            <a className="btn btn-ghost btn-sm wa-link" href={waLink()} target="_blank" rel="noopener" aria-label="WhatsApp">
              <Icon name="whatsapp" className="ico" />
              <span>WhatsApp</span>
            </a>
            <a className="btn btn-signal btn-sm" href="/#contact">
              Book a visit
            </a>
            <button
              ref={btnRef}
              className="menu-btn"
              type="button"
              aria-expanded={open}
              aria-controls="sheet"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((o) => !o)}
            >
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>
      <div className="sheet" id="sheet" hidden={!open}>
        <nav aria-label="Mobile" onClick={(e) => (e.target as Element).closest("a") && setOpen(false)}>
          {MOBILE_NAV.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>
        <a className="btn btn-signal btn-block" href={waLink()} target="_blank" rel="noopener">
          Message us on WhatsApp
        </a>
      </div>
    </>
  );
}
