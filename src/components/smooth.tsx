"use client";

import { useEffect, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

declare global {
  interface Window {
    __loco?: {
      scrollTo: (target: string | number | HTMLElement, opts?: object) => void;
      stop: () => void;
      start: () => void;
      resize: () => void;
    };
  }
}

let registered = false;

export default function SmoothScroll({ children }: { children: ReactNode }) {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.classList.toggle("reduced-motion", reduced);

    if (!registered) {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
      registered = true;
    }

    let destroy: (() => void) | undefined;

    if (reduced) {
      // native scrolling only — reveals render instantly via css
      document.documentElement.classList.add("no-js");
      return;
    }

    let disposed = false;
    (async () => {
      try {
        const LocomotiveScroll = (await import("locomotive-scroll")).default;
        if (disposed) return;

        const scroll = new LocomotiveScroll({
          lenisOptions: {
            lerp: 0.11,
            wheelMultiplier: 1,
            smoothWheel: true,
          },
          scrollCallback: () => {
            ScrollTrigger.update();
          },
          initCustomTicker: (render) => {
            gsap.ticker.add(render);
          },
          destroyCustomTicker: (render) => {
            gsap.ticker.remove(render);
          },
        });

        window.__loco = {
          scrollTo: (target, opts) => {
            scroll.scrollTo(target as never, {
              offset: -56,
              ...opts,
            });
          },
          stop: () => scroll.stop(),
          start: () => scroll.start(),
          resize: () => scroll.resize(),
        };

        const cleanupEffects = setupGlobalEffects();

        destroy = () => {
          cleanupEffects();
          scroll.destroy();
          window.__loco = undefined;
        };

        ScrollTrigger.refresh();
      } catch {
        // smooth scroll failed to boot (import/network error) — fall back
        // to the no-js path so [data-reveal] text stays visible instead of
        // being hidden forever by the css default
        document.documentElement.classList.add("no-js");
      }
    })();

    return () => {
      disposed = true;
      destroy?.();
    };
  }, []);

  return <>{children}</>;
}

/* ------------------------------------------------------------------ */
/* gsap effects layer: reveals, 3d parallax, center-arch, cursor, ui  */
/* ------------------------------------------------------------------ */

function setupGlobalEffects(): () => void {
  const cleanups: Array<() => void> = [];

  // 1. scroll reveals — anything with [data-reveal] rises in fluidly.
  //     the reveal tween is shared so the mutation observer below can
  //     reuse the exact same motion for content added after load
  const revealEls = (els: Element[]) =>
    gsap.to(els, {
      opacity: 1,
      y: 0,
      duration: 0.9,
      ease: "power3.out",
      stagger: 0.09,
      overwrite: true,
    });

  ScrollTrigger.batch("[data-reveal]", {
    start: "top 88%",
    once: true,
    onEnter: revealEls,
  });

  // 1a. content added AFTER load — admin save → revalidate → new rows,
  //     react fast-refresh, cms-driven lists — would never be collected
  //     by the batch above and would sit invisible forever. watch the
  //     dom and hand fresh [data-reveal] nodes to the same reveal flow
  const seen = new WeakSet<Element>();
  document.querySelectorAll("[data-reveal]").forEach((el) => seen.add(el));
  const mo = new MutationObserver(() => {
    const fresh = [...document.querySelectorAll("[data-reveal]")].filter(
      (el) => !seen.has(el),
    );
    if (!fresh.length) return;
    fresh.forEach((el) => seen.add(el));
    ScrollTrigger.batch(fresh, {
      start: "top 88%",
      once: true,
      onEnter: revealEls,
    });
    ScrollTrigger.refresh();
  });
  mo.observe(document.body, { childList: true, subtree: true });
  cleanups.push(() => mo.disconnect());

  // 1b. legacy parallax drift — [data-parallax="8"]
  gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
    const amt = parseFloat(el.dataset.parallax || "8") * 2.6;
    gsap.fromTo(
      el,
      { yPercent: amt },
      {
        yPercent: -amt,
        ease: "none",
        scrollTrigger: {
          trigger: el.parentElement ?? el,
          start: "top bottom",
          end: "bottom top",
          scrub: 0.6,
        },
      },
    );
  });

  // 1c. 3D depth parallax layers — [data-depth] separates background,
  //     midground, and foreground cards with optional perspective pitch
  const isPhone = window.matchMedia("(max-width: 640px)").matches;
  const isCompact = window.matchMedia("(max-width: 900px)").matches;
  gsap.utils.toArray<HTMLElement>("[data-depth]").forEach((el) => {
    if (el.hasAttribute("data-depth-desktop") && isPhone) return;
    const depth = parseFloat(el.dataset.depth || "24");
    const amp = isPhone ? depth * 0.68 : isCompact ? depth * 0.78 : depth;
    const tilt = el.hasAttribute("data-tilt-card");
    const pitch = isPhone ? 1.8 : 3.0;
    const tiltScale = isPhone ? 0.988 : 0.984;
    const trigger = el.closest("section") ?? el;

    if (tilt) {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger,
          start: "top bottom",
          end: "bottom top",
          scrub: 0.75,
        },
      });
      tl.fromTo(
        el,
        { y: amp, rotationX: pitch, scale: tiltScale, transformPerspective: 1100 },
        { y: 0, rotationX: 0, scale: 1, transformPerspective: 1100, ease: "none", duration: 0.5 },
      ).to(
        el,
        { y: -amp, rotationX: -pitch, scale: tiltScale, transformPerspective: 1100, ease: "none", duration: 0.5 },
      );
    } else {
      gsap.fromTo(
        el,
        { y: amp },
        {
          y: -amp,
          ease: "none",
          scrollTrigger: {
            trigger,
            start: "top bottom",
            end: "bottom top",
            scrub: 0.75,
          },
        },
      );
    }
  });

  // 1d. center-arch scroll curve — horizontal text & section labels bow
  //     upward in the middle when scrolling down, downward when scrolling up,
  //     with outer ends anchored and spring settle back to flat
  type ArchItem = { el: HTMLElement; arch: number };
  type ArchGroup = {
    container: HTMLElement;
    amp: number;
    visible: boolean;
    items: ArchItem[];
  };
  type ArchMid = { el: HTMLElement; container: HTMLElement; visible: boolean };

  const archGroups: ArchGroup[] = Array.from(
    document.querySelectorAll<HTMLElement>("[data-arch]"),
  ).map((container) => ({
    container,
    amp: parseFloat(container.dataset.arch || "20"),
    visible: false,
    items: [],
  }));

  const archMids: ArchMid[] = Array.from(
    document.querySelectorAll<HTMLElement>("[data-arch-mid]"),
  ).map((el) => ({
    el,
    container: el.closest<HTMLElement>(".sec-label") ?? el,
    visible: false,
  }));

  if (archGroups.length || archMids.length) {
    const measureArch = () => {
      for (const group of archGroups) {
        const nodes = Array.from(
          group.container.querySelectorAll<HTMLElement>("[data-arch-item]"),
        );
        if (!nodes.length) {
          group.items = [];
          continue;
        }
        let minX = Infinity;
        let maxX = -Infinity;
        for (const n of nodes) {
          const left = n.offsetLeft;
          const right = left + n.offsetWidth;
          if (left < minX) minX = left;
          if (right > maxX) maxX = right;
        }
        const midX = (minX + maxX) * 0.5;
        const halfSpan = Math.max(70, (maxX - minX) * 0.5);
        group.items = nodes.map((n) => {
          const nx = (n.offsetLeft + n.offsetWidth * 0.5 - midX) / halfSpan;
          const c = Math.min(1, Math.abs(nx));
          const arch = Math.pow(Math.cos(c * Math.PI * 0.5), 1.35);
          return { el: n, arch };
        });
      }
    };

    measureArch();
    window.addEventListener("resize", measureArch);
    let fontDisposed = false;
    document.fonts?.ready.then(() => {
      if (!fontDisposed) measureArch();
    });

    const archIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const g = archGroups.find((x) => x.container === entry.target);
          if (g) {
            g.visible = entry.isIntersecting;
            if (!g.visible) {
              for (const item of g.items) {
                if (item.el.style.transform) item.el.style.transform = "";
              }
            }
          }
          const m = archMids.find((x) => x.container === entry.target);
          if (m) {
            m.visible = entry.isIntersecting;
            if (!m.visible && m.el.style.transform) m.el.style.transform = "";
          }
        }
      },
      { rootMargin: "120px 0px" },
    );
    for (const g of archGroups) archIo.observe(g.container);
    for (const m of archMids) archIo.observe(m.container);

    let prevScrollY = window.scrollY;
    let bend = 0;
    let bendVel = 0;
    let wasActive = false;

    const clearArch = () => {
      for (const g of archGroups) {
        for (const item of g.items) {
          if (item.el.style.transform) item.el.style.transform = "";
        }
      }
      for (const m of archMids) {
        if (m.el.style.transform) m.el.style.transform = "";
      }
      wasActive = false;
    };

    const tickArch = (_time: number, deltaMs: number) => {
      const curY = window.scrollY;
      const dy = curY - prevScrollY;
      prevScrollY = curY;

      const hasVisible =
        archGroups.some((g) => g.visible) || archMids.some((m) => m.visible);
      if (!hasVisible && !wasActive) return;

      const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
      const jumped = Math.abs(dy) > window.innerHeight * 1.2;
      const rawSpeed = !jumped ? dy / Math.max(dt * 60, 0.25) : 0;
      const target = hasVisible ? Math.tanh(rawSpeed / 11) : 0;

      const stiffness = 68;
      const damping = 12.6;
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
          clearArch();
        }
        return;
      }

      wasActive = true;
      const small = window.innerWidth <= 640;
      const scale = small ? 0.8 : 1;

      for (const g of archGroups) {
        if (!g.visible) continue;
        const amp = g.amp * scale;
        for (const item of g.items) {
          const y = -item.arch * amp * bend;
          item.el.style.transform =
            Math.abs(y) < 0.05 ? "" : `translate3d(0,${y.toFixed(2)}px,0)`;
        }
      }

      const midY = -11 * scale * bend;
      const midTf =
        Math.abs(midY) < 0.05 ? "" : `translate3d(0,${midY.toFixed(2)}px,0)`;
      for (const m of archMids) {
        if (!m.visible) continue;
        m.el.style.transform = midTf;
      }
    };

    gsap.ticker.add(tickArch);
    cleanups.push(() => {
      fontDisposed = true;
      archIo.disconnect();
      gsap.ticker.remove(tickArch);
      window.removeEventListener("resize", measureArch);
      clearArch();
    });
  }

  // 2. thin scroll progress line pinned to the very top
  const bar = document.createElement("div");
  bar.className = "scroll-progress";
  document.body.appendChild(bar);
  gsap.to(bar, {
    scaleX: 1,
    ease: "none",
    scrollTrigger: { start: 0, end: "max", scrub: 0.3 },
  });
  cleanups.push(() => bar.remove());

  // 3. custom square cursor + context-aware micro label — desktop pointers only
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const dot = document.createElement("div");
    dot.className = "cursor-dot";
    const ring = document.createElement("div");
    ring.className = "cursor-ring";
    const label = document.createElement("div");
    label.className = "cursor-label";
    document.body.append(dot, ring, label);

    const dx = gsap.quickTo(dot, "x", { duration: 0.12, ease: "power3.out" });
    const dy = gsap.quickTo(dot, "y", { duration: 0.12, ease: "power3.out" });
    const rx = gsap.quickTo(ring, "x", { duration: 0.35, ease: "power3.out" });
    const ry = gsap.quickTo(ring, "y", { duration: 0.35, ease: "power3.out" });
    const lx = gsap.quickTo(label, "x", { duration: 0.25, ease: "power3.out" });
    const ly = gsap.quickTo(label, "y", { duration: 0.25, ease: "power3.out" });

    let shown = false;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (!shown) {
        shown = true;
        gsap.set(dot, { x: e.clientX - 5, y: e.clientY - 5 });
        gsap.set(ring, { x: e.clientX - 17, y: e.clientY - 17 });
        gsap.set(label, { x: e.clientX + 20, y: e.clientY + 18 });
        gsap.to([dot, ring], { opacity: 1, duration: 0.2 });
      }
      dx(e.clientX - 5);
      dy(e.clientY - 5);
      rx(e.clientX - 17);
      ry(e.clientY - 17);
      lx(e.clientX + 20);
      ly(e.clientY + 18);
    };

    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== "function") return;
      const ctxEl = target.closest<HTMLElement>("[data-cursor]");
      const interactive = target.closest("a, button, .blog-row, input, textarea");
      const tag = ctxEl?.dataset.cursor || "";

      if (tag) {
        label.textContent = `[${tag}]`;
        gsap.to(label, { autoAlpha: 1, scale: 1, duration: 0.18, ease: "steps(3)", overwrite: "auto" });
      } else {
        gsap.to(label, { autoAlpha: 0, scale: 0.9, duration: 0.15, ease: "steps(3)", overwrite: "auto" });
      }

      gsap.to(ring, {
        scale: tag ? 1.75 : interactive ? 1.55 : 1,
        duration: 0.25,
        ease: "steps(4)",
      });
      gsap.to(dot, { scale: tag || interactive ? 0.4 : 1, duration: 0.25, ease: "steps(4)" });
    };

    window.addEventListener("pointermove", move, { capture: true, passive: true });
    window.addEventListener("pointerover", over, { capture: true, passive: true });
    window.addEventListener("pointerout", over, { capture: true, passive: true });
    cleanups.push(() => {
      window.removeEventListener("pointermove", move, { capture: true });
      window.removeEventListener("pointerover", over, { capture: true });
      window.removeEventListener("pointerout", over, { capture: true });
      dot.remove();
      ring.remove();
      label.remove();
    });
  }

  // 4. magnetic pull on depth buttons
  document.querySelectorAll<HTMLElement>(".btn").forEach((btn) => {
    if (btn.closest(".nav")) return;
    const xTo = gsap.quickTo(btn, "x", { duration: 0.3, ease: "power3.out" });
    const yTo = gsap.quickTo(btn, "y", { duration: 0.3, ease: "power3.out" });

    const onMove = (e: MouseEvent) => {
      const r = btn.getBoundingClientRect();
      xTo((e.clientX - r.left - r.width / 2) * 0.18);
      yTo((e.clientY - r.top - r.height / 2) * 0.3);
    };
    const onLeave = () => {
      xTo(0);
      yTo(0);
    };
    btn.addEventListener("mousemove", onMove);
    btn.addEventListener("mouseleave", onLeave);
    cleanups.push(() => {
      btn.removeEventListener("mousemove", onMove);
      btn.removeEventListener("mouseleave", onLeave);
    });
  });

  // 5. section labels draw their rule line on entry
  gsap.utils.toArray<HTMLElement>(".sec-label").forEach((label) => {
    gsap.from(label, {
      "--line-scale": 0,
      duration: 0.6,
      ease: "steps(6)",
      scrollTrigger: { trigger: label, start: "top 90%", once: true },
    });
  });

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

export function scrollToSection(hash: string) {
  const el = document.querySelector(hash);
  if (!el) return;
  if (window.__loco) {
    window.__loco.scrollTo(el as HTMLElement);
  } else {
    (el as HTMLElement).scrollIntoView({ behavior: "smooth" });
  }
}
