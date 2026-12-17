"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/Icon";
import { waLink } from "@/content/site";
import { solutionBySlug } from "@/content/solutions";
import { demoBySlug } from "@/content/demos";

function pageName(pathname: string): string | undefined {
  const [, a, b] = pathname.split("/");
  if (a === "solutions" && b) return solutionBySlug(b)?.name;
  if (a === "work" && b) return demoBySlug(b)?.title;
  if (a === "demos") return "demo lab";
  if (a === "contact") return "contact";
  return undefined;
}

/** Sticky WhatsApp button: after the hero (home) or 300px (sub pages); hidden while the contact section is on screen. */
export function WhatsAppFab() {
  const pathname = usePathname();
  const ref = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const fab = ref.current;
    if (!fab) return;
    const hero = document.querySelector<HTMLElement>(".hero-track");
    const contact = document.getElementById("contact");
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = innerHeight;
      const past = hero ? hero.getBoundingClientRect().bottom < vh * 0.6 : scrollY > 300;
      const c = contact?.getBoundingClientRect();
      const atContact = !!c && c.top < vh - 120 && c.bottom > 0;
      const show = past && !atContact;
      fab.classList.toggle("show", show);
      fab.tabIndex = show ? 0 : -1;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [pathname]);

  return (
    <a ref={ref} className="wa-fab" href={waLink(pageName(pathname))} target="_blank" rel="noopener" aria-label="Message ForgeLayer on WhatsApp">
      <Icon name="whatsapp" />
    </a>
  );
}
