"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { EMAIL, type Experience } from "@/src/lib/data";
import type { WorkData, ExperienceData } from "@/src/app/page";
import { ArchText, SecLabel } from "./arch-text";
type WorkItem = WorkData;

type DrawerKind = "works" | "about";

export default function About({
  works,
  experience,
}: {
  works: WorkData[];
  experience: ExperienceData[];
}) {
  const [worksOpen, setWorksOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const worksOpenRef = useRef(false);
  const aboutOpenRef = useRef(false);

  const [project, setProject] = useState<WorkItem | null>(null);
  const [exp, setExp] = useState<Experience | null>(null);
  const worksRef = useRef<HTMLDivElement>(null);
  const aboutRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const expPopRef = useRef<HTMLDivElement>(null);

  // park the drawers and popup off-screen via gsap (css transforms would
  // fight gsap's own transform bookkeeping)
  useEffect(() => {
    gsap.set(worksRef.current, { xPercent: -103 });
    gsap.set(aboutRef.current, { xPercent: 103 });
    gsap.set(popRef.current, { xPercent: 103 });
    gsap.set(expPopRef.current, { xPercent: -103 });
  }, []);

  const spawnDrawerScan = useCallback((el: HTMLElement, dir: -1 | 1) => {
    el.querySelectorAll(".drawer-scan").forEach((n) => n.remove());
    const beam = document.createElement("div");
    beam.className = "drawer-scan";
    el.appendChild(beam);
    gsap.fromTo(
      beam,
      { left: dir === -1 ? "100%" : "0%", autoAlpha: 1 },
      {
        left: dir === -1 ? "0%" : "100%",
        autoAlpha: 0,
        duration: 0.42,
        ease: "steps(7)",
        onComplete: () => beam.remove(),
      },
    );
  }, []);

  const animateSidebarIn = useCallback(
    (
      el: HTMLElement,
      dir: -1 | 1,
      triggerEl: HTMLElement | null | undefined,
      titleSel: string,
      titleText: string,
      itemsSel: string,
    ) => {
      gsap.registerPlugin(ScrambleTextPlugin);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const items = el.querySelectorAll<HTMLElement>(itemsSel);
      gsap.killTweensOf(el);
      gsap.killTweensOf(items);

      if (reduced) {
        gsap.set(el, { visibility: "visible", xPercent: 0, y: 0, scale: 1, skewX: 0 });
        gsap.set(items, { clearProps: "all" });
        return;
      }

      const rect = triggerEl?.getBoundingClientRect();
      const dy = rect ? (rect.top + rect.height / 2 - window.innerHeight / 2) * 0.28 : 0;

      gsap.set(el, { visibility: "visible" });
      gsap.fromTo(
        el,
        { xPercent: dir * 103, y: dy, scale: 0.95, skewX: dir * 2.5 },
        {
          xPercent: 0,
          y: 0,
          scale: 1,
          skewX: 0,
          duration: 0.58,
          ease: "power3.out",
          clearProps: "skewX",
        },
      );
      spawnDrawerScan(el, dir);

      const titleEl = el.querySelector<HTMLElement>(titleSel);
      if (titleEl && titleText) {
        gsap.fromTo(
          titleEl,
          { scrambleText: { text: "", chars: "lowerCase" } },
          {
            scrambleText: { text: titleText, chars: "lowerCase", speed: 0.7 },
            duration: 0.45,
            delay: 0.14,
            overwrite: "auto",
          },
        );
      }

      if (items.length) {
        gsap.fromTo(
          items,
          { x: dir * 22, autoAlpha: 0 },
          {
            x: 0,
            autoAlpha: 1,
            duration: 0.42,
            stagger: 0.04,
            delay: 0.15,
            ease: "power3.out",
            clearProps: "transform,opacity,visibility",
          },
        );
      }
    },
    [spawnDrawerScan],
  );

  const animateSidebarOut = useCallback(
    (el: HTMLElement, dir: -1 | 1, itemsSel: string, onDone?: () => void) => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const items = el.querySelectorAll<HTMLElement>(itemsSel);
      gsap.killTweensOf(el);
      gsap.killTweensOf(items);

      if (reduced) {
        gsap.set(el, {
          xPercent: dir * 103,
          y: 0,
          scale: 1,
          skewX: 0,
          visibility: "hidden",
        });
        onDone?.();
        return;
      }

      spawnDrawerScan(el, dir === -1 ? 1 : -1);
      if (items.length) {
        gsap.to(items, {
          x: dir * 18,
          autoAlpha: 0,
          duration: 0.22,
          stagger: 0.02,
          ease: "power2.in",
        });
      }

      gsap.to(el, {
        xPercent: dir * 103,
        scale: 0.96,
        skewX: -dir * 2.5,
        duration: 0.44,
        delay: 0.06,
        ease: "power3.in",
        onComplete: () => {
          gsap.set(el, { visibility: "hidden", y: 0, scale: 1, skewX: 0 });
          gsap.set(items, { clearProps: "all" });
          onDone?.();
        },
      });
    },
    [spawnDrawerScan],
  );

  const openDrawer = useCallback(
    (kind: DrawerKind, triggerEl?: HTMLElement | null) => {
      const isWorks = kind === "works";
      const el = isWorks ? worksRef.current : aboutRef.current;
      const otherEl = isWorks ? aboutRef.current : worksRef.current;
      if (!el) return;

      if (isWorks) {
        setWorksOpen(true);
        worksOpenRef.current = true;
      } else {
        setAboutOpen(true);
        aboutOpenRef.current = true;
      }

      el.style.zIndex = "71";
      if (otherEl) otherEl.style.zIndex = "70";

      window.__loco?.stop();
      animateSidebarIn(
        el,
        isWorks ? -1 : 1,
        triggerEl,
        ".drawer-title-text",
        isWorks ? "my works" : "more about me",
        ".drawer-body > *",
      );
      el.querySelector("button")?.focus();
    },
    [animateSidebarIn],
  );

  const closeDrawer = useCallback(
    (kind: DrawerKind) => {
      const isWorks = kind === "works";
      const el = isWorks ? worksRef.current : aboutRef.current;
      if (!el) return;

      if (isWorks) {
        setWorksOpen(false);
        worksOpenRef.current = false;
      } else {
        setAboutOpen(false);
        aboutOpenRef.current = false;
      }

      animateSidebarOut(el, isWorks ? -1 : 1, ".drawer-body > *");

      if (!worksOpenRef.current && !aboutOpenRef.current && !project && !exp) {
        window.__loco?.start();
      }
    },
    [animateSidebarOut, project, exp],
  );

  const openProject = useCallback(
    (p: WorkItem, cardEl?: HTMLElement | null) => {
      setProject(p);
      const el = popRef.current;
      if (!el) return;
      window.requestAnimationFrame(() => {
        animateSidebarIn(el, 1, cardEl, ".project-pop-title", p.title, ".project-pop-body > *");
        el.querySelector("button")?.focus();
      });
    },
    [animateSidebarIn],
  );

  const closeProject = useCallback(() => {
    const el = popRef.current;
    if (!el) return;
    animateSidebarOut(el, 1, ".project-pop-body > *", () => setProject(null));
    if (!worksOpenRef.current && !aboutOpenRef.current) window.__loco?.start();
  }, [animateSidebarOut]);

  const openExp = useCallback(
    (x: Experience, cardEl?: HTMLElement | null) => {
      setExp(x);
      const el = expPopRef.current;
      if (!el) return;
      // slides in from the LEFT so it never hides behind the right-side drawer
      window.requestAnimationFrame(() => {
        animateSidebarIn(el, -1, cardEl, ".project-pop-title", x.title, ".project-pop-body > *");
        el.querySelector("button")?.focus();
      });
    },
    [animateSidebarIn],
  );

  const closeExp = useCallback(() => {
    const el = expPopRef.current;
    if (!el) return;
    animateSidebarOut(el, -1, ".project-pop-body > *", () => setExp(null));
    if (!worksOpenRef.current && !aboutOpenRef.current) window.__loco?.start();
  }, [animateSidebarOut]);

  // esc closes the topmost layer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (project) {
        closeProject();
      } else if (exp) {
        closeExp();
      } else if (worksOpenRef.current && aboutOpenRef.current) {
        closeDrawer("works");
        closeDrawer("about");
      } else if (worksOpenRef.current) {
        closeDrawer("works");
      } else if (aboutOpenRef.current) {
        closeDrawer("about");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [project, exp, closeProject, closeExp, closeDrawer]);

  return (
    <>
      <section className="about" id="about">
        <div className="container">
          <SecLabel index="01" label="about" />

          <div className="about-grid">
            <div className="about-side left" data-depth="32">
              <button
                className="text-link"
                id="open-works"
                type="button"
                data-cursor="open"
                aria-expanded={worksOpen}
                onClick={(e) => openDrawer("works", e.currentTarget)}
              >
                <span className="nf arrow" aria-hidden="true">&#xf060;</span>
                <span>my works</span>
              </button>
            </div>

            <div className="depth-layer" data-depth="10">
              <p
                className="about-copy"
                data-reveal
                data-arch="20"
                aria-label="i am bram — a fullstack developer who cares about the details most people scroll past."
              >
                <ArchText
                  mode="words"
                  segments={[
                    { text: "i am bram — a fullstack developer who cares about the " },
                    { text: "details most people scroll past.", className: "dim" },
                  ]}
                />
              </p>
              <p
                className="about-note"
                data-arch="10"
                aria-label="banjarmasin, indonesia — building at reddev"
              >
                <ArchText
                  mode="words"
                  segments={[{ text: "banjarmasin, indonesia — building at reddev" }]}
                />
              </p>
            </div>

            <div className="about-side right" data-depth="32">
              <button
                className="text-link flip"
                id="open-about"
                type="button"
                data-cursor="open"
                aria-expanded={aboutOpen}
                onClick={(e) => openDrawer("about", e.currentTarget)}
              >
                <span>more about me</span>
                <span className="nf arrow" aria-hidden="true">&#xf061;</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* works drawer — slides in from the left */}
      <div
        className="drawer from-left"
        ref={worksRef}
        role="dialog"
        aria-modal="true"
        aria-label="my works"
        aria-hidden={!worksOpen}
        onPointerDown={() => {
          if (worksRef.current) worksRef.current.style.zIndex = "71";
          if (aboutRef.current) aboutRef.current.style.zIndex = "70";
        }}
      >
        <div className="drawer-head px-dots-dark">
          <span className="drawer-title">
            <span className="nf" aria-hidden="true">&#xf0c9;</span>{" "}
            <span className="drawer-title-text">my works</span>
          </span>
          <button className="drawer-close" type="button" onClick={() => closeDrawer("works")}>
            <span className="nf" aria-hidden="true">&#xf00d;</span> <span>close</span>
          </button>
        </div>
        <div className="drawer-body" data-lenis-prevent>
          {works.length === 0 && (
            <div className="drawer-empty">
              <p className="empty-title">no works here yet</p>
              <p className="small">
                the shelf is still being stocked — real projects land here soon.
              </p>
            </div>
          )}
          {works.map((p) => (
            <button
              className="wcard"
              key={p.id}
              type="button"
              data-cursor="open"
              onClick={(e) => openProject(p, e.currentTarget)}
            >
              {p.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="wcard-img" src={p.image} alt="" loading="lazy" />
              )}
              <div className="wcard-top">
                <span className="wcard-title">{p.title}</span>
                <span className="wcard-year">{p.year}</span>
              </div>
              <p className="wcard-desc">{p.desc}</p>
              <div className="wcard-tags">
                {p.stack.map((s) => (
                  <span className="wcard-tag" key={s}>
                    {s}
                  </span>
                ))}
              </div>
            </button>
          ))}
          {/* ask sits at the very end of the scroll */}
          <div className="drawer-end px-dots-dark">
            <p className="big-ask">gimme some work</p>
            <p className="small">
              out of projects to show? the inbox is open —{" "}
              <a href="mailto:punyaibra@gmail.com" style={{ textDecoration: "underline" }}>
                punyaibra@gmail.com
              </a>
            </p>
          </div>
        </div>
      </div>

      {/* more-about drawer — slides in from the right */}
      <div
        className="drawer from-right"
        ref={aboutRef}
        role="dialog"
        aria-modal="true"
        aria-label="more about me"
        aria-hidden={!aboutOpen}
        onPointerDown={() => {
          if (aboutRef.current) aboutRef.current.style.zIndex = "71";
          if (worksRef.current) worksRef.current.style.zIndex = "70";
        }}
      >
        <div className="drawer-head px-dots-dark">
          <span className="drawer-title">
            <span className="nf" aria-hidden="true">&#xf19d;</span>{" "}
            <span className="drawer-title-text">more about me</span>
          </span>
          <button className="drawer-close" type="button" onClick={() => closeDrawer("about")}>
            <span className="nf" aria-hidden="true">&#xf00d;</span> <span>close</span>
          </button>
        </div>
        <div className="drawer-body" data-lenis-prevent>
          {experience.length === 0 && (
            <div className="drawer-empty">
              <p className="empty-title">nothing written here yet</p>
              <p className="small">the story section is still being typed.</p>
            </div>
          )}
          {experience.map((x) => (
            <button
              className="wcard"
              key={x.title}
              type="button"
              data-cursor="open"
              onClick={(e) => openExp(x, e.currentTarget)}
            >
              {x.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="wcard-img" src={x.image} alt="" loading="lazy" />
              )}
              <div className="wcard-top">
                <span className="wcard-title">{x.title}</span>
                <span className="wcard-period">{x.period}</span>
              </div>
              <p className="wcard-desc">
                {x.place} — {x.desc}
              </p>
            </button>
          ))}
          {/* closing note sits at the very end of the scroll */}
          <div className="drawer-end px-dots-dark">
            <p className="big-ask">say hi anytime</p>
            <p className="small">
              there is more where that came from —{" "}
              <a href={`mailto:${EMAIL}`} style={{ textDecoration: "underline" }}>
                {EMAIL}
              </a>
            </p>
          </div>
        </div>
      </div>

      {/* project detail popup */}
      <div
        className="project-pop"
        ref={popRef}
        role="dialog"
        aria-modal="true"
        aria-label={project?.title ?? "project"}
      >
        <div className="project-pop-head">
          <span className="drawer-title">
            <span className="nf" aria-hidden="true">&#xf08e;</span> {project?.title ?? ""}
          </span>
          <button className="pop-close" type="button" onClick={closeProject}>
            <span className="nf" aria-hidden="true">&#xf00d;</span> <span>close</span>
          </button>
        </div>
        {project && (
          <div className="project-pop-body" data-lenis-prevent>
            {project.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={project.image} alt="" />
            )}
            <h3 className="project-pop-title">{project.title}</h3>
            <p className="wcard-year">
              {project.year} — {project.stack.join(" / ")}
            </p>
            <p className="project-pop-desc">{project.detail}</p>
            {project.link && (
              <p style={{ marginTop: "1.5rem" }}>
                <a className="btn" href={project.link} target="_blank" rel="noreferrer">
                  <span className="nf" aria-hidden="true">&#xf09b;</span>
                  <span>view source</span>
                </a>
              </p>
            )}
          </div>
        )}
      </div>
      {/* experience detail popup — slides from the LEFT so the right-side
          drawer never covers it */}
      <div
        className="project-pop from-left"
        ref={expPopRef}
        role="dialog"
        aria-modal="true"
        aria-label={exp?.title ?? "experience"}
      >
        <div className="project-pop-head">
          <span className="drawer-title">
            <span className="nf" aria-hidden="true">&#xf19d;</span> {exp?.title ?? ""}
          </span>
          <button className="pop-close" type="button" onClick={closeExp}>
            <span className="nf" aria-hidden="true">&#xf00d;</span> <span>close</span>
          </button>
        </div>
        {exp && (
          <div className="project-pop-body" data-lenis-prevent>
            {exp.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={exp.image} alt="" />
            )}
            <h3 className="project-pop-title">{exp.title}</h3>
            <p className="wcard-year">{exp.period}</p>
            <p className="project-pop-desc">{exp.detail}</p>
          </div>
        )}
      </div>
    </>
  );
}
