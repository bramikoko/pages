"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Draggable } from "gsap/Draggable";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import {
  animateWinClose,
  animateWinOpen,
  createWinDraggable,
  getWinBounds,
} from "@/src/lib/win-fx";
import { ICON_SVGS } from "@/src/lib/icon-svgs";
import { resolveIconSlug } from "@/src/lib/icon-aliases";
import type { Skill } from "@/src/lib/data";
import { ArchText, SecLabel } from "./arch-text";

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
  const winRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const dragInstRef = useRef<Draggable | null>(null);
  const [active, setActive] = useState<{ s: Skill; soft: boolean } | null>(null);
  // the modal is portaled to <body> — inside the section it would be
  // trapped by the section's stacking context and slide under the nav
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // which mobile group & skill accordion rows are expanded
  const [openGroups, setOpenGroups] = useState<Set<"hard" | "soft">>(new Set());
  const [open, setOpen] = useState<Set<string>>(new Set());
  const mobileRef = useRef<HTMLDivElement>(null);

  // whether a row travels is decided by MEASURED overflow, not card
  // count: a row that fits the viewport (or all skills fitting together
  // cleanly on one desktop screen) renders static — visible immediately,
  // no horizontal scroll needed. the count guess below only covers the
  // first paint; useLayoutEffect corrects it before paint
  const SCROLL_MIN = 5;
  const [hardFits, setHardFits] = useState(skills.length < SCROLL_MIN);
  const [softFits, setSoftFits] = useState(softSkills.length < SCROLL_MIN);
  const [wrapped, setWrapped] = useState(false);
  const needsScroll = !(hardFits && softFits);

  // measure each row's real content width (cards + gaps) against the
  // viewport; resize re-measures. if a single row overflows slightly but
  // all skills together still fit comfortably inside one screen as a
  // centered wrapped grid, render static on one screen with no scroll
  useLayoutEffect(() => {
    const GAP = 20; // 1.25rem
    const DEFAULT_CARD_W = 268;
    const measure = () => {
      const el = root.current;
      if (!el) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const available = vw - 48; // 1.5rem side padding

      const sampleCard = el.querySelector<HTMLElement>(".skill-card");
      const cardW = sampleCard?.offsetWidth || DEFAULT_CARD_W;

      const rowWidth = (count: number) =>
        count === 0 ? 0 : count * cardW + (count - 1) * GAP;

      const hardSingle = rowWidth(skills.length) <= available;
      const softSingle = rowWidth(softSkills.length) <= available;

      if (hardSingle && softSingle) {
        setHardFits((prev) => (prev ? prev : true));
        setSoftFits((prev) => (prev ? prev : true));
        setWrapped((prev) => (prev ? false : prev));
        return;
      }

      const containerW = Math.min(available, 1200 - 48);
      const cols = Math.max(1, Math.floor((containerW + GAP) / (cardW + GAP)));
      const hardRows = skills.length === 0 ? 1 : Math.ceil(skills.length / cols);
      const softRows = softSkills.length === 0 ? 1 : Math.ceil(softSkills.length / cols);
      const ROW_H = 158;
      const estHeight =
        165 +
        (44 + hardRows * ROW_H + Math.max(0, hardRows - 1) * GAP) +
        40 +
        (44 + softRows * ROW_H + Math.max(0, softRows - 1) * GAP);

      if (cols >= 2 && estHeight <= vh - 88) {
        setHardFits((prev) => (prev ? prev : true));
        setSoftFits((prev) => (prev ? prev : true));
        setWrapped((prev) => (prev ? prev : true));
      } else {
        setHardFits((prev) => (prev === hardSingle ? prev : hardSingle));
        setSoftFits((prev) => (prev === softSingle ? prev : softSingle));
        setWrapped((prev) => (prev ? false : prev));
      }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [skills, softSkills]);

  // bars fill + terminal percentage decode via IntersectionObserver
  useEffect(() => {
    const section = root.current;
    if (!section) return;
    gsap.registerPlugin(ScrambleTextPlugin);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          section.classList.add("seen");
          if (!reduced) {
            section.querySelectorAll<HTMLElement>(".skills-viewport .skill-pct").forEach((el, i) => {
              const target = el.textContent || "";
              if (!target) return;
              gsap.fromTo(
                el,
                { scrambleText: { text: "00%", chars: "0123456789%" } },
                {
                  scrambleText: { text: target, chars: "0123456789%", speed: 0.7 },
                  duration: 0.55,
                  delay: Math.min(0.45, i * 0.025),
                  overwrite: "auto",
                },
              );
            });
          }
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
    const layer = card.closest<HTMLElement>(".row-cards") ?? card.parentElement; // .row-cards — shared stacking parent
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
    // re-run when fit/wrap states flip: moving a row between the track
    // and the static branch remounts its cards, and listeners attached
    // to the old elements would be lost
  }, [skills, softSkills, hardFits, softFits, wrapped]);

  // the horizontal stage + unified fluid "meleyot" wave across the whole
  // skills section (labels, heading words, traveling rows, static cards,
  // and empty states) so nothing sits frozen while scrolling
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const ctx = gsap.context(() => {
      gsap.matchMedia().add("(min-width: 901px)", () => {
        const el = root.current;
        const track = trackRef.current;
        const space = spaceRef.current;
        if (!el || !track) return;

        const travelRows = () =>
          Array.from(track.querySelectorAll<HTMLElement>(".row-cards:not(.centered)"));
        const distance = () => {
          const rows = travelRows();
          if (!rows.length) return 0;
          return Math.max(0, Math.max(...rows.map((r) => r.scrollWidth)) - window.innerWidth + 48);
        };

        const rows = needsScroll ? travelRows() : [];
        const setSpace = () => {
          if (!space) return;
          space.style.height =
            needsScroll && rows.length ? `${distance() + window.innerHeight * 0.4}px` : "0px";
        };
        setSpace();

        if (!needsScroll || !rows.length || !space) {
          el.querySelectorAll<HTMLElement>(
            ".skills-viewport .sec-label, .skills-viewport .skills-head-drift, .skills-viewport .row-label-slot, .skills-viewport .skill-empty-slot, .skills-viewport .skill-slot",
          ).forEach((node) => {
            if (node.style.transform) node.style.transform = "";
          });
          return;
        }

        ScrollTrigger.addEventListener("refreshInit", setSpace);
        const hTween = gsap.to(rows, {
          x: (_i, rowEl) => -(rowEl.scrollWidth - window.innerWidth + 48),
          // in-out easing — the travel eases in when the stick engages and
          // eases out when it releases
          ease: "power2.inOut",
          scrollTrigger: {
            // the spacer is the trigger: unlike the sticky element itself
            // it measures correctly even mid-scroll
            trigger: space,
            start: "top bottom",
            end: () => `+=${distance() + window.innerHeight * 0.4}`,
            scrub: 1.15,
            invalidateOnRefresh: true,
          },
        });

        if (reduced) {
          return () => {
            ScrollTrigger.removeEventListener("refreshInit", setSpace);
          };
        }

        type SlotMetric = { el: HTMLElement; centerOffset: number };
        type RowMetric = { el: HTMLElement; originLeft: number; slots: SlotMetric[] };
        type StaticMetric = { el: HTMLElement; screenCx: number };
        type DriftTarget = { el: HTMLElement; amp: number };

        let travelMetrics: RowMetric[] = [];
        let staticMetrics: StaticMetric[] = [];
        let driftTargets: DriftTarget[] = [];

        const measureWave = () => {
          travelMetrics = rows.map((row) => {
            const curX = Number(gsap.getProperty(row, "x")) || 0;
            const originLeft = row.getBoundingClientRect().left - curX;
            const slots = Array.from(row.querySelectorAll<HTMLElement>(".skill-slot")).map(
              (slotEl) => ({
                el: slotEl,
                centerOffset: slotEl.offsetLeft + slotEl.offsetWidth * 0.5,
              }),
            );
            return { el: row, originLeft, slots };
          });

          staticMetrics = Array.from(
            el.querySelectorAll<HTMLElement>(".skills-viewport .row-cards.centered"),
          ).flatMap((row) => {
            const rowLeft = row.getBoundingClientRect().left;
            return Array.from(row.querySelectorAll<HTMLElement>(".skill-slot")).map((slotEl) => ({
              el: slotEl,
              screenCx: rowLeft + slotEl.offsetLeft + slotEl.offsetWidth * 0.5,
            }));
          });

          const secLabel = el.querySelector<HTMLElement>(".skills-viewport .sec-label");
          const heading = el.querySelector<HTMLElement>(".skills-viewport .skills-head-drift");
          const labelSlots = Array.from(
            el.querySelectorAll<HTMLElement>(".skills-viewport .row-label-slot"),
          );
          const emptySlots = Array.from(
            el.querySelectorAll<HTMLElement>(".skills-viewport .skill-empty-slot"),
          );

          driftTargets = [];
          if (secLabel) driftTargets.push({ el: secLabel, amp: -8 });
          if (heading) driftTargets.push({ el: heading, amp: -14 });
          labelSlots.forEach((slotEl, idx) =>
            driftTargets.push({ el: slotEl, amp: idx % 2 === 0 ? -10 : 8 }),
          );
          emptySlots.forEach((slotEl) => driftTargets.push({ el: slotEl, amp: -8 }));
        };

        measureWave();
        ScrollTrigger.addEventListener("refreshInit", measureWave);
        window.addEventListener("resize", measureWave);
        let fontDisposed = false;
        document.fonts?.ready.then(() => {
          if (!fontDisposed) measureWave();
        });

        const leadRow = rows[0];
        const st = hTween.scrollTrigger;
        let prevX = Number(gsap.getProperty(leadRow, "x")) || 0;
        let bend = 0;
        let bendVel = 0;
        let wasActive = false;

        const syncPrev = () => {
          prevX = Number(gsap.getProperty(leadRow, "x")) || 0;
        };
        ScrollTrigger.addEventListener("refresh", syncPrev);

        const clearWave = () => {
          for (const rm of travelMetrics) {
            for (const s of rm.slots) {
              if (s.el.style.transform) s.el.style.transform = "";
            }
          }
          for (const s of staticMetrics) {
            if (s.el.style.transform) s.el.style.transform = "";
          }
          for (const d of driftTargets) {
            if (d.el.style.transform) d.el.style.transform = "";
          }
          wasActive = false;
        };

        // edge-only "meleyot" curve: center zone stays dead flat & level;
        // only the outer left (up) and outer right (down) wings flex
        const applyCardWave = (
          slotEl: HTMLElement,
          nx: number,
          maxY: number,
          currentBend: number,
          driftX = 0,
        ) => {
          if (nx < -2 || nx > 2) {
            if (slotEl.style.transform) slotEl.style.transform = "";
            return;
          }
          const DEADZONE = 0.28;
          const ax = Math.abs(nx);
          const edgeT =
            ax <= DEADZONE ? 0 : Math.min(1.22, (ax - DEADZONE) / (1 - DEADZONE));
          const curve = edgeT * edgeT;
          const dir = nx < 0 ? -1 : 1;

          const y = dir * curve * maxY * currentBend;
          const rot = edgeT * 5.2 * currentBend;

          if (Math.abs(y) < 0.05 && Math.abs(rot) < 0.02 && Math.abs(driftX) < 0.05) {
            if (slotEl.style.transform) slotEl.style.transform = "";
            return;
          }
          slotEl.style.transform = `translate3d(${driftX.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${rot.toFixed(2)}deg)`;
        };

        const tickWave = (_time: number, deltaMs: number) => {
          const curX = Number(gsap.getProperty(leadRow, "x")) || 0;
          const dx = curX - prevX;
          prevX = curX;

          const active = Boolean(st?.isActive);
          if (!active && dx === 0 && !wasActive) return;

          const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const jumped = Math.abs(dx) > vw * 0.6;

          // driven strictly by horizontal scroll glide (starts only when horizontal scroll starts)
          const rowSpeed = !jumped && active ? -dx / Math.max(dt * 60, 0.25) : 0;
          const target = Math.tanh(rowSpeed / 9);

          // slightly underdamped spring for elastic fluid feel
          const stiffness = 64;
          const damping = 12.2;
          const accel = (target - bend) * stiffness - bendVel * damping;
          bendVel += accel * dt;
          bend += bendVel * dt;

          if (
            Math.abs(bend) < 0.0015 &&
            Math.abs(bendVel) < 0.0015 &&
            Math.abs(target) < 0.0015
          ) {
            if (wasActive) {
              bend = 0;
              bendVel = 0;
              clearWave();
            }
            return;
          }

          wasActive = true;
          const halfW = Math.max(1, vw * 0.5);
          const maxCardY = Math.min(52, Math.max(26, Math.min(vw * 0.036, vh * 0.056)));

          for (const rm of travelMetrics) {
            const rowX = Number(gsap.getProperty(rm.el, "x")) || 0;
            for (const s of rm.slots) {
              const screenCx = rm.originLeft + rowX + s.centerOffset;
              applyCardWave(s.el, (screenCx - halfW) / halfW, maxCardY, bend, 0);
            }
          }

          for (const s of staticMetrics) {
            applyCardWave(s.el, (s.screenCx - halfW) / halfW, maxCardY, bend, -6 * bend);
          }

          for (const d of driftTargets) {
            d.el.style.transform = `translate3d(${(d.amp * bend).toFixed(2)}px,0,0)`;
          }
        };

        gsap.ticker.add(tickWave);

        return () => {
          fontDisposed = true;
          gsap.ticker.remove(tickWave);
          ScrollTrigger.removeEventListener("refreshInit", setSpace);
          ScrollTrigger.removeEventListener("refreshInit", measureWave);
          ScrollTrigger.removeEventListener("refresh", syncPrev);
          window.removeEventListener("resize", measureWave);
          clearWave();
        };
      });
    }, root);

    return () => ctx.revert();
  }, [needsScroll, hardFits, softFits, wrapped, skills, softSkills]);

  // ------- skill modal (draggable, shared CRT open/close/drag FX) -------
  const openSkill = useCallback((s: Skill, soft: boolean) => {
    const win = winRef.current;
    const bd = backdropRef.current;
    if (!win) return;
    setActive({ s, soft });
    window.__loco?.stop();
    window.requestAnimationFrame(() => {
      animateWinOpen(win, bd, dragInstRef.current);
      // the modal's bar fills in from zero
      if (barRef.current) {
        gsap.fromTo(
          barRef.current,
          { width: "0%" },
          { width: `${s.pct}%`, duration: 0.9, delay: 0.2, ease: "power3.out" },
        );
      }
      win.querySelector("button")?.focus();
    });
  }, []);

  const closeSkill = useCallback(() => {
    const win = winRef.current;
    const bd = backdropRef.current;
    if (!win) return;
    animateWinClose(win, bd, () => setActive(null));
    window.__loco?.start();
  }, []);

  // dragging by the title bar with InertiaPlugin momentum — re-runs when portal mounts
  useEffect(() => {
    if (!mounted) return;
    const win = winRef.current;
    const bar = win?.querySelector<HTMLElement>(".win-bar");
    if (!win || !bar) return;

    const inst = createWinDraggable(win, bar);
    dragInstRef.current = inst;
    const onResize = () => inst.applyBounds(getWinBounds(win));
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      inst.kill();
      dragInstRef.current = null;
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
    <div className="skill-slot" key={`${soft ? "soft" : "hard"}-${s.name}-${i}`}>
      <button
        type="button"
        data-reveal
        data-cursor="inspect"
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
    </div>
  );

  const emptyRow = (label: string) => (
    <div className="skill-empty-slot">
      <div className="skill-row-empty">
        <p className="empty-title">no {label} listed yet</p>
        <p className="small">this shelf is still being stocked.</p>
      </div>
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



  const toggleGroup = useCallback((group: "hard" | "soft") => {
    const opening = !openGroups.has(group);
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
    if (opening && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.requestAnimationFrame(() => {
        const grpEl = mobileRef.current?.querySelector<HTMLElement>(`.skm-group[data-group="${group}"]`);
        if (!grpEl) return;
        gsap.registerPlugin(ScrambleTextPlugin);
        grpEl.querySelectorAll<HTMLElement>(".skm-pct").forEach((el, i) => {
          const target = el.dataset.pctLabel || el.textContent || "";
          if (!target) return;
          el.dataset.pctLabel = target;
          gsap.fromTo(
            el,
            { scrambleText: { text: "00%", chars: "0123456789%" } },
            {
              scrambleText: { text: target, chars: "0123456789%", speed: 0.75 },
              duration: 0.45,
              delay: Math.min(0.28, i * 0.03),
              overwrite: "auto",
            },
          );
        });
      });
    }
  }, [openGroups]);

  const toggleSkm = useCallback((key: string) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // keep ScrollTrigger positions for lower sections accurate as mobile
  // nested accordions expand/collapse
  useEffect(() => {
    const mobileEl = mobileRef.current;
    if (!mobileEl) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => ScrollTrigger.refresh());
    });
    ro.observe(mobileEl);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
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
              <div className="skm-meta-row">
                <p className="skm-level">
                  {level(s.pct)} — {soft ? "soft skill" : "hard skill"}
                </p>
                <button
                  type="button"
                  className="bl-chip skm-inspect"
                  onClick={() => openSkill(s, soft)}
                >
                  inspect
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      className={`skills${needsScroll ? "" : " no-pin"}${wrapped ? " wrapped" : ""}`}
      id="skills"
      ref={root}
    >
      <div className="skills-viewport">
        <div className="skills-stage">
          <div className="skills-head">
            <SecLabel index="02" label="skills" />
            <div className="skills-head-drift">
              <h2
                className="h-display"
                style={{ fontSize: "clamp(2rem, 5vw, 3.6rem)" }}
                data-reveal
                data-arch="24"
                aria-label="things i am dangerous with"
              >
                <ArchText
                  segments={[
                    { text: "things i am " },
                    { text: "dangerous", className: "outline" },
                    { text: " with" },
                  ]}
                />
              </h2>
            </div>
          </div>

          {/* labels live in the row WRAPPERS, which never translate —
              only the .row-cards travel, so "hard skills" and "soft
              skills" stay put while the cards pass under them */}
          <div className="skills-track" ref={trackRef}>
            <div className="skill-row" data-side="right">
              <div className="row-label-slot">
                <span className="row-label" data-reveal>hard skills</span>
              </div>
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
                <div className="row-label-slot">
                  <span className="row-label" data-reveal>soft skills</span>
                </div>
                <div className="row-cards" data-row="soft">
                  {softSkills.map((s, i) => renderCard(s, i, true))}
                </div>
              </div>
            )}
          </div>

          {softFits && (
            <div className="skill-row static" data-side="left">
              <div className="row-label-slot">
                <span className="row-label" data-reveal>soft skills</span>
              </div>
              {softSkills.length === 0 ? (
                emptyRow("soft skills")
              ) : (
                <div className="row-cards centered" data-row="soft">
                  {softSkills.map((s, i) => renderCard(s, i, true))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* travel room for the sticky viewport — its height is set by js */}
      <div className="skills-scroll-space" ref={spaceRef} aria-hidden="true" />

      {/* mobile — nested collapse: outer group (hard / soft) -> inner skill items */}
      <div className="skills-mobile" ref={mobileRef}>
        <div className="skills-head">
          <SecLabel index="02" label="skills" />
          <h2
            className="h-display"
            style={{ fontSize: "clamp(1.85rem, 8vw, 3.6rem)" }}
            data-reveal
            data-arch="24"
            aria-label="things i am dangerous with"
          >
            <ArchText
              mode="words"
              segments={[
                { text: "things i am " },
                { text: "dangerous", className: "outline" },
                { text: " with" },
              ]}
            />
          </h2>
        </div>

        {(
          [
            { key: "hard" as const, label: "hard skills", list: skills, soft: false },
            { key: "soft" as const, label: "soft skills", list: softSkills, soft: true },
          ] as const
        ).map(({ key, label, list, soft }) => {
          const groupOpen = openGroups.has(key);
          return (
            <div
              className={`skm-group${groupOpen ? " open" : ""}`}
              data-group={key}
              data-reveal
              key={key}
            >
              <button
                className="skm-group-head"
                type="button"
                aria-expanded={groupOpen}
                onClick={() => toggleGroup(key)}
              >
                <span className="skm-group-title">{label}</span>
                <span className="skm-group-count">[{list.length}]</span>
                <span className="skm-chev nf" aria-hidden="true">
                  {groupOpen ? "\uf077" : "\uf078"}
                </span>
              </button>
              <div className="skm-group-body">
                <div>
                  <div className="skm-group-inner">
                    {list.length === 0
                      ? emptyRow(label)
                      : list.map((s, i) => skmItem(s, `${key}-${i}`, soft))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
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
        <div className="win-bar px-dots" data-cursor="drag">
          <span className="win-title">
            <span className="nf" aria-hidden="true">&#xf02d;</span>{" "}
            <span
              className="win-title-text"
              data-title={active ? `${active.s.name}.skill` : "skill.info"}
            >
              {active ? `${active.s.name}.skill` : "skill.info"}
            </span>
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
