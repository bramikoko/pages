"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ICON_SVGS } from "@/src/lib/icon-svgs";
import { resolveIconSlug } from "@/src/lib/icon-aliases";
import type { Skill } from "@/src/lib/data";

export default function Skills({
  skills,
  softSkills,
}: {
  skills: Skill[];
  softSkills: Skill[];
}) {
  const root = useRef<HTMLElement>(null);
  const spaceRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progRef = useRef<HTMLElement>(null);
  const progWrapRef = useRef<HTMLDivElement>(null);
  const winRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const [active, setActive] = useState<{ s: Skill; soft: boolean } | null>(null);
  // the modal is portaled to <body> — inside the section it would be
  // trapped by the section's stacking context and slide under the nav
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // which mobile accordion rows are expanded
  const [open, setOpen] = useState<Set<string>>(new Set());

  // whether a row travels is decided by MEASURED overflow, not card
  // count: a row that fits the viewport renders static and centered —
  // visible immediately, no scroll needed. the count guess below only
  // covers the first paint; useLayoutEffect corrects it before the user
  // can see a wrong layout
  const SCROLL_MIN = 6;
  const [hardFits, setHardFits] = useState(skills.length < SCROLL_MIN);
  const [softFits, setSoftFits] = useState(softSkills.length < SCROLL_MIN);
  const needsScroll = !(hardFits && softFits);

  // measure each row's real content width (cards + gaps) against the
  // viewport; resize re-measures. offsetWidth works wherever the row is
  // rendered — in the traveling track or pinned static outside it
  useLayoutEffect(() => {
    const measure = () => {
      const el = root.current;
      if (!el) return;
      const available = window.innerWidth - 48; // 1.5rem side padding
      const widthOf = (name: string) => {
        const row = el.querySelector(`[data-row="${name}"]`);
        // a missing row means empty data: it fits (its empty-state notice
        // renders instead). returning Infinity here made the empty soft
        // row flip into the track and its notice never appear
        if (!row) return 0;
        const cards = row.querySelectorAll<HTMLElement>(".skill-card");
        if (!cards.length) return 0; // empty row always fits
        let w = 0;
        cards.forEach((c) => (w += c.offsetWidth));
        return w + 20 * (cards.length - 1); // 1.25rem gaps
      };
      const hardNext = widthOf("hard") <= available;
      const softNext = widthOf("soft") <= available;
      setHardFits((prev) => (prev === hardNext ? prev : hardNext));
      setSoftFits((prev) => (prev === softNext ? prev : softNext));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [skills, softSkills]);

  // bars fill via a plain IntersectionObserver + a class — smooth and
  // independent of any scroll machinery
  useEffect(() => {
    const section = root.current;
    if (!section) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          section.classList.add("seen");
          io.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -25% 0px" },
    );
    io.observe(section);
    return () => io.disconnect();
  }, []);

  // hover sparks — pixel squares shoot out from BEHIND the card: they
  // spawn on the card's perimeter in the parent layer (z-index below the
  // opaque card) and travel outward, so they read as pixels escaping
  // from under the card's edges. steps() easing keeps the motion blocky;
  // the reduced-motion guard matches the drawer's .burst-px behavior
  const spawnSparks = (card: HTMLElement) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layer = card.parentElement; // .skills-cards — shared stacking parent
    if (!layer) return;
    const now = Date.now();
    const last = Number(card.dataset.sparkAt ?? 0);
    if (now - last < 450) return; // a burst is still live
    card.dataset.sparkAt = String(now);
    const lr = layer.getBoundingClientRect();
    const cr = card.getBoundingClientRect();
    const cx = cr.left - lr.left + cr.width / 2;
    const cy = cr.top - lr.top + cr.height / 2;
    for (let i = 0; i < 24; i++) {
      const px = document.createElement("i");
      px.className = "skill-spark";
      const size = 3 + Math.floor(Math.random() * 3);
      const edge = Math.floor(Math.random() * 4);
      const t = Math.random();
      let x: number, y: number;
      if (edge === 0) { x = cr.left - lr.left + t * cr.width; y = cr.top - lr.top; }
      else if (edge === 1) { x = cr.left - lr.left + cr.width; y = cr.top - lr.top + t * cr.height; }
      else if (edge === 2) { x = cr.left - lr.left + t * cr.width; y = cr.top - lr.top + cr.height; }
      else { x = cr.left - lr.left; y = cr.top - lr.top + t * cr.height; }
      px.style.cssText = `width:${size}px;height:${size}px;left:${x}px;top:${y}px;`;
      layer.appendChild(px);
      const dx = x + size / 2 - cx;
      const dy = y + size / 2 - cy;
      const len = Math.max(1, Math.hypot(dx, dy));
      const life = 0.7 + Math.random() * 0.6;
      gsap.to(px, {
        x: (dx / len) * (30 + Math.random() * 50),
        y: (dy / len) * (30 + Math.random() * 50),
        duration: life,
        ease: "steps(6)",
      });
      gsap.to(px, {
        opacity: 0,
        duration: life * 0.45,
        delay: life * 0.55,
        ease: "steps(4)",
        onComplete: () => px.remove(),
      });
    }
  };

  // hover micro-interactions: icon nudge + pixel sparks + card lift.
  // the empty-state card joins in (lift + sparks, nothing to nudge).
  // spawnSparks is defined below and only called from the handlers
  useEffect(() => {
    const cards = root.current?.querySelectorAll<HTMLElement>(
      ".skill-card, .skill-row-empty",
    );
    if (!cards?.length) return;
    const cleaners: Array<() => void> = [];
    cards.forEach((card) => {
      const icon = card.querySelector(".skill-icon");
      const enter = () => {
        if (icon) {
          gsap.fromTo(
            icon,
            { x: -3, skewX: -12 },
            { x: 0, skewX: 0, duration: 0.35, ease: "power2.out" },
          );
        }
        spawnSparks(card);
        gsap.to(card, { x: -2, y: -2, duration: 0.16, ease: "steps(3)" });
      };
      const leave = () => {
        gsap.to(card, { x: 0, y: 0, duration: 0.16, ease: "steps(3)" });
      };
      card.addEventListener("mouseenter", enter);
      card.addEventListener("mouseleave", leave);
      cleaners.push(() => {
        card.removeEventListener("mouseenter", enter);
        card.removeEventListener("mouseleave", leave);
      });
    });
    return () => cleaners.forEach((fn) => fn());
    // re-run when the fit states flip: moving a row between the track
    // and the static branch remounts its cards, and listeners attached
    // to the old elements would be lost — the soft row's hover died
    // exactly this way
  }, [hardFits, softFits]);

  // the horizontal stage — sticky viewport + spacer instead of
  // ScrollTrigger pin: the browser handles the stick, so entering and
  // leaving the section cannot snap even on fast scrolls
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      gsap.matchMedia().add("(min-width: 901px)", () => {
        const track = trackRef.current;
        // everything fits → fully static: no tween, no trigger, no
        // travel room. the section starts visible without any scrolling
        if (!track || !needsScroll) {
          if (spaceRef.current) spaceRef.current.style.height = "0px";
          return;
        }

        // travel distance is per-row: each overflowing row travels just
        // far enough to clear the viewport, so a short row stops moving
        // instead of sliding off screen with the long one
        const travelRows = () =>
          Array.from(track.querySelectorAll<HTMLElement>(".row-cards:not(.centered)"));
        const distance = () => {
          const rows = travelRows();
          if (!rows.length) return 0;
          return Math.max(...rows.map((r) => r.scrollWidth)) - window.innerWidth + 48;
        };
        const skewSetter = gsap.quickSetter(".skill-card", "skewX", "deg");
        const skewProxy = { v: 0 };
        const progInner = progRef.current;
        const progWrap = progWrapRef.current;
        const STEPS = 16; // blocky pixel fill — progress snaps to blocks

        // travel room comes from a plain spacer div + CSS sticky — NOT
        // ScrollTrigger pin (the fixed-position swap at pin engage/release
        // is what snapped on fast scrolls)
        const space = spaceRef.current;
        const setSpace = () => {
          if (!space) return;
          space.style.height = needsScroll
            ? `${distance() + window.innerHeight * 0.4}px`
            : "0px";
        };
        setSpace();
        ScrollTrigger.addEventListener("refreshInit", setSpace);

        gsap.to(travelRows(), {
          x: (_i, el) => -(el.scrollWidth - window.innerWidth + 48),
          // in-out easing — the travel eases in when the stick engages and
          // eases out when it releases
          ease: "power2.inOut",
          scrollTrigger: {
            // the spacer is the trigger: unlike the sticky element itself
            // it measures correctly even mid-scroll
            trigger: space,
            start: "top bottom",
            end: () => `+=${distance() + window.innerHeight * 0.4}`,
            scrub: 1.2,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const skew = gsap.utils.clamp(-8, 8, self.getVelocity() / -350);
              if (Math.abs(skew) > Math.abs(skewProxy.v)) {
                skewProxy.v = skew;
                gsap.to(skewProxy, {
                  v: 0,
                  duration: 0.8,
                  ease: "power3.out",
                  overwrite: true,
                  onUpdate: () => skewSetter(skewProxy.v),
                });
              }
              if (progInner) {
                // quantize to blocks; mapped through the same ease as the
                // track so the meter stays in sync with the eased travel
                const eased = gsap.parseEase("power2.inOut")(self.progress);
                gsap.set(progInner, {
                  scaleX: Math.round(eased * STEPS) / STEPS,
                });
              }
              if (progWrap) {
                gsap.to(progWrap, {
                  autoAlpha: self.isActive ? 1 : 0,
                  duration: 0.25,
                  overwrite: "auto",
                });
              }
            },
          },
        });
      });
    }, root);

    return () => ctx.revert();
  }, [needsScroll, hardFits, softFits]);

  // ------- skill modal (draggable, like the blog reader) -------
  const openSkill = useCallback((s: Skill, soft: boolean) => {
    const win = winRef.current;
    const bd = backdropRef.current;
    if (!win) return;
    setActive({ s, soft });
    window.__loco?.stop();

    const w = win.offsetWidth;
    const h = win.offsetHeight;
    const x = Math.max(16, (window.innerWidth - w) / 2 + (Math.random() * 60 - 30));
    const y = Math.max(70, (window.innerHeight - h) / 2 + (Math.random() * 40 - 20));
    gsap.set(win, { x, y });
    gsap.set(win, { visibility: "visible", scale: 0.92, autoAlpha: 0 });
    gsap.to(win, { scale: 1, autoAlpha: 1, duration: 0.45, ease: "power3.out" });
    if (bd) {
      gsap.set(bd, { visibility: "visible", autoAlpha: 0 });
      gsap.to(bd, { autoAlpha: 1, duration: 0.4, ease: "power2.out" });
    }
    // the modal's bar fills in from zero
    if (barRef.current) {
      gsap.fromTo(
        barRef.current,
        { width: "0%" },
        { width: `${s.pct}%`, duration: 0.9, delay: 0.2, ease: "power3.out" },
      );
    }
    win.querySelector("button")?.focus();
  }, []);

  const closeSkill = useCallback(() => {
    const win = winRef.current;
    const bd = backdropRef.current;
    if (!win) return;
    gsap.to(win, {
      scale: 0.94,
      autoAlpha: 0,
      duration: 0.3,
      ease: "power2.in",
      onComplete: () => gsap.set(win, { visibility: "hidden" }),
    });
    if (bd) {
      gsap.to(bd, {
        autoAlpha: 0,
        duration: 0.3,
        ease: "power2.in",
        onComplete: () => gsap.set(bd, { visibility: "hidden" }),
      });
    }
    window.__loco?.start();
    setActive(null);
  }, []);

  // dragging by the title bar — re-runs when the portal mounts, since
  // the window node doesn't exist on the first render
  useEffect(() => {
    if (!mounted) return;
    const win = winRef.current;
    const bar = win?.querySelector<HTMLElement>(".win-bar");
    if (!win || !bar) return;

    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("button")) return;
      const rect = win.getBoundingClientRect();
      drag.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      try {
        bar.setPointerCapture(e.pointerId);
      } catch {
        // synthetic pointer events have no capturable pointer
      }
    };
    const move = (e: PointerEvent) => {
      if (!drag.current) return;
      const x = e.clientX - drag.current.dx;
      const y = e.clientY - drag.current.dy;
      gsap.set(win, {
        x: Math.min(Math.max(x, -win.offsetWidth + 120), window.innerWidth - 120),
        y: Math.min(Math.max(y, 0), window.innerHeight - 60),
      });
    };
    const up = () => {
      drag.current = null;
    };

    bar.addEventListener("pointerdown", down);
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", up);
    bar.addEventListener("pointercancel", up);
    return () => {
      bar.removeEventListener("pointerdown", down);
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", up);
      bar.removeEventListener("pointercancel", up);
    };
  }, [mounted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && active) closeSkill();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, closeSkill]);


  // rows: real data only — no fake padding. the soft row's cards
  // flex wider so both rows still end at the same point -------
  const renderCard = (s: Skill, i: number, soft = false) => (
    <button
      key={`${soft ? "soft" : "hard"}-${s.name}-${i}`}
      type="button"
      data-reveal
      className={`skill-card ${soft ? "soft" : ["tall", "short", "mid"][i % 3]}`}
      onClick={() => openSkill(s, soft)}
    >
      <SkillIcon icon={s.icon} name={s.name} />
      <div className="skill-name">{s.name}</div>
      <div className="skill-pct">{s.pct}%</div>
      <div className="skill-bar">
        <i data-pct={s.pct} style={{ "--pct": `${s.pct}%` } as React.CSSProperties} />
      </div>
    </button>
  );

  const emptyRow = (label: string) => (
    <div className="skill-row-empty">
      <p className="empty-title">no {label} listed yet</p>
      <p className="small">this shelf is still being stocked.</p>
    </div>
  );

  const level = (pct: number) => (pct >= 90 ? "advanced" : pct >= 75 ? "solid" : "growing");

  // icons come from two sources: nerd font glyphs (legacy rows) or
  // simple-icons slugs ("react", "nextdotjs" — see simpleicons.org).
  // slugs render as an INLINE svg from the embedded path data in
  // src/lib/icon-svgs.ts — zero network requests for everything known.
  // a slug that is NOT embedded yet (added to the cms after the last
  // dev/build) renders through /api/icon/<slug>.svg, which the server
  // fetches once and caches — so a new skill's icon appears immediately,
  // no restart, no manual step. predev/prebuild embed it properly on
  // the next start; an unknown-to-both slug falls back to the letter
  const NF_RE = /[\uE000-\uF8FF]/;
  const SkillIcon = ({ icon, name, big = false }: { icon: string; name: string; big?: boolean }) => {
    const slug = icon && !NF_RE.test(icon)
      ? resolveIconSlug(icon.trim().toLowerCase())
      : null;
    const svg = slug ? ICON_SVGS[slug] : null;
    if (svg) {
      return (
        <span
          className={big ? "skill-win-icon skill-ic" : "skill-icon skill-ic"}
          aria-hidden="true"
        >
          <svg
            viewBox={`0 0 ${svg.w} ${svg.h}`}
            width="1em"
            height="1em"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: svg.body }}
          />
        </span>
      );
    }
    if (slug && /^[a-z0-9.-]{1,64}$/.test(slug)) {
      return (
        <span
          className={
            (big ? "skill-win-icon skill-ic" : "skill-icon skill-ic") + " skill-ic-remote"
          }
          aria-hidden="true"
          style={{ "--icon": `url("/api/icon/${encodeURIComponent(slug)}.svg")` } as React.CSSProperties}
        />
      );
    }
    if (icon) {
      return (
        <span className={big ? "skill-win-icon nf" : "skill-icon nf"} aria-hidden="true">
          {icon}
        </span>
      );
    }
    return (
      <span className={big ? "skill-win-icon nf" : "skill-icon nf"} aria-hidden="true">
        {name.trim()[0]?.toLowerCase() ?? "?"}
      </span>
    );
  };



  const toggleSkm = useCallback((key: string) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const skmItem = (s: Skill, key: string, soft: boolean) => {
    const isOpen = open.has(key);
    return (
      <div className={`skm-item${isOpen ? " open" : ""}`} key={key}>
        <button
          className="skm-head"
          type="button"
          aria-expanded={isOpen}
          onClick={() => toggleSkm(key)}
        >
          <SkillIcon icon={s.icon} name={s.name} />
          <span className="skm-name">{s.name}</span>
          <span className="skm-pct">{s.pct}%</span>
          <span className="skm-chev nf" aria-hidden="true">
            {isOpen ? "\uf077" : "\uf078"}
          </span>
        </button>
        <div className="skm-body">
          <div>
            <div className="skm-inner">
              <div className="skill-bar">
                <i style={{ "--pct": `${s.pct}%` } as React.CSSProperties} />
              </div>
              <p className="skm-desc">{s.desc}</p>
              <p className="skm-level">
                {level(s.pct)} — {soft ? "soft skill" : "hard skill"}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className={`skills${needsScroll ? "" : " no-pin"}`} id="skills" ref={root}>
      <div className="skills-viewport">
        <div className="skills-stage">
          <div className="skills-head">
            <p className="sec-label">
              <span className="sec-index">02</span> skills
            </p>
            <h2 className="h-display" style={{ fontSize: "clamp(2rem, 5vw, 3.6rem)" }} data-reveal>
              things i am <span className="outline">dangerous</span> with
            </h2>
          </div>

          {/* labels live in the row WRAPPERS, which never translate —
              only the .row-cards travel, so "hard skills" and "soft
              skills" stay put while the cards pass under them */}
          <div className="skills-track" ref={trackRef}>
            <div className="skill-row" data-side="right">
              <span className="row-label" data-reveal>hard skills</span>
              {skills.length === 0 ? (
                emptyRow("hard skills")
              ) : (
                <div
                  data-row="hard"
                  className={`row-cards${hardFits ? " centered" : ""}`}
                >
                  {skills.map((s, i) => renderCard(s, i))}
                </div>
              )}
            </div>
            {/* too few soft cards to fill a scrolling row → render the row
                OUTSIDE the traveling track so it stays pinned while the
                hard cards pass; enough cards → it travels like the rest */}
            {!softFits && (
              <div className="skill-row" data-side="left">
                <span className="row-label">soft skills</span>
                <div className="row-cards" data-row="soft">
                  {softSkills.map((s, i) => renderCard(s, i, true))}
                </div>
              </div>
            )}
          </div>

          {softFits && (
            <div className="skill-row static" data-side="left">
              <span className="row-label" data-reveal>soft skills</span>
              {softSkills.length === 0 ? (
                emptyRow("soft skills")
              ) : (
                <div className="row-cards centered" data-row="soft">
                  {softSkills.map((s, i) => renderCard(s, i, true))}
                </div>
              )}
            </div>
          )}

          {/* horizontal travel meter — ascii bracket + pixel track, only
              visible while the horizontal scroll is active */}
          <div className="skills-progress" ref={progWrapRef} aria-hidden="true">
            <span className="bracket">[</span>
            <span className="track">
              <i ref={progRef} />
            </span>
            <span className="bracket">]</span>
          </div>
        </div>
      </div>

      {/* travel room for the sticky viewport — its height is set by js */}
      <div className="skills-scroll-space" ref={spaceRef} aria-hidden="true" />

      {/* mobile — same data as a tap-to-expand list, no pinned scroll */}
      <div className="skills-mobile">
        <div className="skills-head">
          <p className="sec-label">
            <span className="sec-index">02</span> skills
          </p>
          <h2 className="h-display" style={{ fontSize: "clamp(2rem, 8vw, 3.6rem)" }}>
            things i am <span className="outline">dangerous</span> with
          </h2>
        </div>

        <div className="skm-group">
          <span className="skm-label">hard skills</span>
          {skills.length === 0 ? (
            emptyRow("hard skills")
          ) : (
            skills.map((s, i) => skmItem(s, `h${i}`, false))
          )}
        </div>

        <div className="skm-group">
          <span className="skm-label">soft skills</span>
          {softSkills.length === 0 ? (
            emptyRow("soft skills")
          ) : (
            softSkills.map((s, i) => skmItem(s, `s${i}`, true))
          )}
        </div>
      </div>

      {/* dim backdrop so the skill modal owns the screen — portaled to
          <body> so it stacks above nav, drawers and everything else */}
      {mounted &&
        createPortal(
          <>
      <div className="win-backdrop" ref={backdropRef} onClick={closeSkill} aria-hidden="true" />

      {/* draggable skill modal — same window treatment as the blog reader */}
      <div
        className="win skill-win"
        ref={winRef}
        role="dialog"
        aria-modal="true"
        aria-label={active ? `${active.s.name} details` : "skill details"}
      >
        <div className="win-bar px-dots">
          <span className="win-title">
            <span className="nf" aria-hidden="true">&#xf02d;</span>{" "}
            {active ? `${active.s.name}.skill` : "skill.info"}
          </span>
          <button className="pop-close" type="button" onClick={closeSkill}>
            <span className="nf" aria-hidden="true">&#xf00d;</span> <span>close</span>
          </button>
        </div>
        <div className="win-body skill-win-body" data-lenis-prevent>
          {active && (
            <>
              <div className="skill-win-head">
                <SkillIcon icon={active.s.icon} name={active.s.name} big />
                <div>
                  <h3 className="skill-win-name">{active.s.name}</h3>
                  <p className="skill-win-meta">
                    {active.soft ? "soft skill" : "hard skill"} — {level(active.s.pct)}
                  </p>
                </div>
                <span className="skill-win-pct">{active.s.pct}%</span>
              </div>
              <div className="skill-bar skill-win-bar">
                <i ref={barRef} style={{ width: `${active.s.pct}%` }} />
              </div>
              <p className="skill-win-desc">{active.s.desc}</p>
            </>
          )}
        </div>
          </div>
        </>
      ,
      document.body,
      )}
    </section>
  );
}
