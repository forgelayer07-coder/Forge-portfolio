import type { CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import { CHANNELS } from "@/content/contact";
import { ContactForm } from "./ContactForm";

export function Contact() {
  return (
    <section className="contact" id="contact" aria-labelledby="contact-h">
      <div className="wrap contact-grid">
        <div className="contact-copy">
          <p className="label dark-label">Contact</p>
          <h2 id="contact-h" className="h2 contact-h" data-scale="">
            Show us one process that slows you down.
          </h2>
          <p className="contact-lead">We’ll sit with your team, walk the process end to end and show you what it looks like connected.</p>
          <ul className="channels">
            {CHANNELS.map((c, i) => (
              <li key={c.title} data-reveal="" style={{ "--i": i } as CSSProperties}>
                <a className={`channel${c.primary ? " primary" : ""}`} href={c.href} {...(c.external ? { target: "_blank", rel: "noopener" } : {})}>
                  <span className="ch-ico">
                    <Icon name={c.icon} />
                  </span>
                  <span>
                    <b>{c.title}</b>
                    <small>{c.detail}</small>
                  </span>
                  <span className="arrow" aria-hidden="true">
                    →
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <p className="placeholder-note">Phone, email and booking link are placeholders until the domain and numbers are final.</p>
        </div>
        <ContactForm />
      </div>
    </section>
  );
}
