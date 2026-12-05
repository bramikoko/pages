"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { ArchText, SecLabel } from "./arch-text";

export type ContactLinkData = {
  id: number | string;
  platform: string;
  label: string;
  url: string;
};

// per-platform chrome (icon, note, external flag) — the url/label come
// from the database; this only decorates what the db returns
const META: Record<string, { icon: string; note: string; external: boolean }> = {
  github: { icon: "\uf09b", note: "code, issues, and commit history", external: true },
  email: { icon: "\uf0e0", note: "the fastest way to reach me", external: false },
  whatsapp: { icon: "\uf232", note: "whatsapp — say who you are first", external: true },
  instagram: { icon: "\uf16d", note: "behind the screen", external: true },
  reddit: { icon: "\uf1a1", note: "lurking, mostly", external: true },
  linkedin: { icon: "\uf0e1", note: "the serious one — recruiters welcome", external: true },
  x: { icon: "\ue61b", note: "thoughts in short bursts", external: true },
  youtube: { icon: "\uf167", note: "watch me build, occasionally", external: true },
  tiktok: { icon: "\ue07b", note: "quick dev clips", external: true },
  discord: { icon: "\uf392", note: "the fastest chat", external: true },
};


export default function Contact({
  links: dbLinks = [],
}: {
  links?: ContactLinkData[];
}) {
  // the database is the only source — no rows, no links
  const resolved = dbLinks.map((l) => ({
    href: l.url,
    icon: META[l.platform]?.icon ?? "\uf02d",
    label: l.label,
    note: META[l.platform]?.note ?? "",
    external: META[l.platform]?.external ?? true,
  }));

  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger, ScrambleTextPlugin);
    const cleaners: Array<() => void> = [];
    const ctx = gsap.context(() => {
      // heading words rise in
      gsap.from(".contact-title", {
        yPercent: 60,
        autoAlpha: 0,
        duration: 0.8,
        ease: "power3.out",
        scrollTrigger: { trigger: root.current, start: "top 80%", once: true },
      });
      // stepped shutter reveal on contact panel
      const panel = root.current?.querySelector<HTMLElement>(".contact-panel");
      if (panel) {
        gsap.fromTo(
          panel,
          { clipPath: "inset(0 0 100% 0)", autoAlpha: 0 },
          {
            clipPath: "inset(-12px -12px -12px -12px)",
            autoAlpha: 1,
            duration: 0.55,
            ease: "steps(6)",
            clearProps: "clipPath",
            scrollTrigger: { trigger: panel, start: "top 86%", once: true },
          },
        );
      }
      // links cascade in
      gsap.from(".contact-link", {
        y: 40,
        autoAlpha: 0,
        duration: 0.6,
        ease: "power3.out",
        stagger: 0.12,
        scrollTrigger: { trigger: ".contact-links", start: "top 88%", once: true },
      });
      // arrow nudge + terminal scramble on note hover
      root.current?.querySelectorAll<HTMLElement>(".contact-link").forEach((link) => {
        const arrow = link.querySelector(".nf");
        const note = link.querySelector<HTMLElement>(".contact-link-note");
        const noteText = note?.dataset.note || note?.textContent || "";
        const onEnter = () => {
          if (arrow) {
            gsap.fromTo(arrow, { x: -6 }, { x: 0, duration: 0.3, ease: "power2.out" });
          }
          if (note && noteText) {
            gsap.to(note, {
              scrambleText: { text: noteText, chars: "lowerCase", speed: 0.75 },
              duration: 0.42,
              overwrite: true,
            });
          }
        };
        link.addEventListener("mouseenter", onEnter);
        cleaners.push(() => link.removeEventListener("mouseenter", onEnter));
      });
    }, root);
    return () => {
      cleaners.forEach((fn) => fn());
      ctx.revert();
    };
  }, []);

  return (
    <section className="contact" id="contact" ref={root}>
      <div className="container">
        <SecLabel index="05" label="contact" />
        <div className="depth-layer" data-depth="-8">
          <h2
            className="contact-title"
            data-arch="24"
            aria-label="got something to build?"
          >
            <ArchText
              segments={[
                { text: "got something " },
                { text: "to build?", className: "outline" },
              ]}
            />
          </h2>
        </div>

        <div className="depth-layer" data-depth="34" data-tilt-card>
          <div className="contact-panel">
            <div className="contact-panel-bar px-dots">
              <span className="contact-panel-title">
                <span className="nf" aria-hidden="true">&#xf1e6;</span> contact.channels
              </span>
              <span className="contact-panel-meta">
                [{resolved.length} {resolved.length === 1 ? "channel" : "channels"}]
              </span>
            </div>

            <div className="contact-links">
              {resolved.map((l) => (
                <a
                  key={l.label}
                  className="contact-link"
                  href={l.href}
                  data-cursor="open"
                  target={l.external ? "_blank" : undefined}
                  rel={l.external ? "noreferrer" : undefined}
                >
                  <span className="fill" aria-hidden="true" />
                  <span className="nf contact-link-icon" aria-hidden="true">
                    {l.icon}
                  </span>
                  <span className="contact-link-label">{l.label}</span>
                  <span className="contact-link-note" data-note={l.note}>{l.note}</span>
                </a>
              ))}
              {resolved.length === 0 && (
                <div className="drawer-empty contact-empty">
                  <p className="empty-title">no links wired yet</p>
                  <p className="small">the wall is still being built — check back soon.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
