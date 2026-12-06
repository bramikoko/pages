"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { heroHookLines, heroDesc, profile, GITHUB } from "@/src/lib/data";
import { scrollToSection } from "./smooth";

const GLYPHS = "▚▞▛▜▘▝▖▗░▒▓#*+=<>/\\|01";

export default function Hero() {
  const root = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // live github profile — the static data.ts numbers are only the SSR/
  // fallback view; on mount we refresh from the api (30 min localStorage
  // cache so a page full of visitors never burns the 60 req/h limit)
  const [gh, setGh] = useState(profile);
  useEffect(() => {
    const KEY = "gh-profile";
    const TTL = 30 * 60 * 1000;
    const apply = (d: Record<string, unknown>) =>
      setGh((p) => ({
        ...p,
        // the whole site is lowercase — keep api strings in line
        name: ((d.name as string) || p.name).toLowerCase(),
        bio: ((d.bio as string) || p.bio).toLowerCase(),
        location: ((d.location as string) || p.location).toLowerCase(),
        followers: (d.followers as number) ?? p.followers,
        following: (d.following as number) ?? p.following,
        repos: (d.public_repos as number) ?? p.repos,
        avatar: (d.avatar_url as string) || p.avatar,
      }));
    try {
      const c = JSON.parse(localStorage.getItem(KEY) || "null");
      if (c?.d && Date.now() - c.t < TTL) {
        apply(c.d);
        return;
      }
    } catch {
      // broken cache entry — just refetch
    }
    fetch(`https://api.github.com/users/${profile.handle}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        apply(d);
        try {
          localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), d }));
        } catch {
          // private mode — cache is best-effort
        }
      })
      .catch(() => {
        // offline / rate-limited — the static numbers stay
      });
  }, []);

  // intro + parallax + marquee velocity sync
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger, Draggable, InertiaPlugin, ScrambleTextPlugin);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let resetTimer = 0;
    const ctx = gsap.context(() => {
      gsap.from(".hero-eyebrow", { y: 16, autoAlpha: 0, duration: 0.7, ease: "power3.out" });
      if (!reduced) {
        const eyText = root.current?.querySelector<HTMLElement>(".hero-eyebrow-text");
        if (eyText) {
          gsap.fromTo(
            eyText,
            { scrambleText: { text: "", chars: GLYPHS } },
            {
              scrambleText: { text: eyText.textContent || "", chars: GLYPHS, speed: 0.65 },
              duration: 0.85,
              delay: 0.12,
              ease: "none",
            },
          );
        }
      }
      gsap.from(".hero-title .char", {
        yPercent: 110,
        autoAlpha: 0,
        duration: 0.8,
        ease: "power3.out",
        stagger: { each: 0.02, from: "start" },
        delay: 0.15,
      });
      gsap.from(".hero-sub, .hero-ctas", {
        y: 24,
        autoAlpha: 0,
        duration: 0.8,
        stagger: 0.14,
        ease: "power3.out",
        delay: 0.7,
      });
      gsap.from(".gh-card", {
        autoAlpha: 0,
        scale: 0.85,
        duration: 0.8,
        ease: "power3.out",
        delay: 0.9,
      });
      // .nav lives outside this section — pass the element directly so
      // the context scope doesn't hide it (scoped selector text = not found)
      const navEl = document.querySelector(".nav");
      if (navEl) gsap.from(navEl, { yPercent: -100, duration: 0.6, ease: "power3.out" });

      // parallax drift on the title
      gsap.to(".hero-title", {
        yPercent: -26,
        ease: "none",
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
      });
      gsap.to(".hero-eyebrow", {
        yPercent: 90,
        ease: "none",
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
      });
      gsap.to(".hero-sub", {
        yPercent: 60,
        ease: "none",
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
      });

      // marquee synced to scroll velocity & direction
      const track = document.querySelector(".hero-marquee-track");
      if (track && !reduced) {
        const mq = gsap.to(track, { xPercent: -50, ease: "none", duration: 22, repeat: -1 });
        ScrollTrigger.create({
          start: 0,
          end: "max",
          onUpdate: (self) => {
            const vel = self.getVelocity();
            if (Math.abs(vel) < 15) return;
            const boost = gsap.utils.clamp(-4.5, 4.5, 1 + vel / 320);
            gsap.to(mq, { timeScale: boost, duration: 0.18, overwrite: true });
            window.clearTimeout(resetTimer);
            resetTimer = window.setTimeout(() => {
              gsap.to(mq, { timeScale: 1, duration: 0.65, ease: "power2.out", overwrite: true });
            }, 120);
          },
        });
      }
    }, root);

    return () => {
      window.clearTimeout(resetTimer);
      ctx.revert();
    };
  }, []);

  // easter egg: scramble the hook on hover via ScrambleTextPlugin
  const scramble = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = titleRef.current;
    if (!el) return;
    const chars = Array.from(el.querySelectorAll<HTMLElement>(".char"));
    chars.forEach((c, i) => {
      const target = c.dataset.ch ?? "";
      if (!target.trim()) return;
      gsap.to(c, {
        scrambleText: { text: target, chars: GLYPHS, speed: 0.7 },
        duration: 0.42,
        delay: i * 0.018,
        overwrite: "auto",
      });
    });
  };

  // draggable (with InertiaPlugin throw physics) + teleporting profile card
  useEffect(() => {
    const card = cardRef.current;
    const hero = root.current;
    if (!card || !hero) return;
    gsap.registerPlugin(Draggable, InertiaPlugin);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // --- tilt on hover ---
    const rx = gsap.quickTo(card, "rotationX", { duration: 0.4, ease: "power2.out" });
    const ry = gsap.quickTo(card, "rotationY", { duration: 0.4, ease: "power2.out" });
    const onTilt = (e: MouseEvent) => {
      if (dragging) return;
      const r = card.getBoundingClientRect();
      rx(-((e.clientY - r.top) / r.height - 0.5) * 10);
      ry(((e.clientX - r.left) / r.width - 0.5) * 10);
    };
    const onTiltEnd = () => {
      rx(0);
      ry(0);
    };
    card.addEventListener("mousemove", onTilt);
    card.addEventListener("mouseleave", onTiltEnd);

    let dragging = false;
    let moved = false;
    let lastX = 0;
    let hovered = false;

    const shedPx = () => {
      if (reduced) return;
      if (hero.querySelectorAll(".drag-px").length > 90) return;
      const hr = hero.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      for (let i = 0; i < 2; i++) {
        const px = document.createElement("i");
        px.className = "drag-px";
        const size = 3 + Math.floor(Math.random() * 4);
        px.style.cssText =
          `width:${size}px;height:${size}px;` +
          `left:${cr.left - hr.left + Math.random() * cr.width}px;` +
          `top:${cr.top - hr.top + Math.random() * cr.height}px;`;
        hero.appendChild(px);
        gsap.to(px, {
          x: (Math.random() - 0.5) * 26,
          y: 8 + Math.random() * 20,
          duration: 0.9 + Math.random() * 0.7,
          ease: "steps(6)",
        });
        gsap.to(px, {
          opacity: 0,
          duration: 0.5,
          delay: 0.9 + Math.random() * 0.4,
          ease: "steps(4)",
          onComplete: () => px.remove(),
        });
      }
    };

    const burstPx = () => {
      if (reduced) return;
      const hr = hero.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      const cx = cr.left - hr.left + cr.width / 2;
      const cy = cr.top - hr.top + cr.height / 2;
      for (let i = 0; i < 12; i++) {
        const px = document.createElement("i");
        px.className = "drag-px";
        const size = 2 + Math.floor(Math.random() * 3);
        const x = cr.left - hr.left + cr.width * (0.1 + Math.random() * 0.8);
        const y = cr.top - hr.top + cr.height * (0.1 + Math.random() * 0.8);
        px.style.cssText =
          `width:${size}px;height:${size}px;left:${x}px;top:${y}px;`;
        hero.appendChild(px);
        const dx = x - cx;
        const dy = y - cy;
        const len = Math.max(1, Math.hypot(dx, dy));
        gsap.to(px, {
          x: (dx / len) * (18 + Math.random() * 26),
          y: (dy / len) * (18 + Math.random() * 26),
          opacity: 0,
          duration: 0.5 + Math.random() * 0.4,
          ease: "steps(6)",
          onComplete: () => px.remove(),
        });
      }
    };

    const onHoverStart = () => {
      hovered = true;
    };
    const onHoverEnd = () => {
      hovered = false;
    };
    card.addEventListener("mouseenter", onHoverStart);
    card.addEventListener("mouseleave", onHoverEnd);

    const leanToMove = () => {
      const cx = (gsap.getProperty(card, "x") as number) || 0;
      const vx = cx - lastX;
      lastX = cx;
      if (Math.random() < 0.85) shedPx();
      gsap.to(card, {
        rotation: gsap.utils.clamp(-10, 10, vx * 0.55),
        duration: 0.28,
        ease: "power2.out",
        overwrite: "auto",
      });
    };

    const finishDrop = () => {
      const hadDragged = moved;
      dragging = false;
      card.classList.remove("dragging");
      hero.classList.remove("dragging-card");
      if (hadDragged) burstPx();
      gsap.to(card, {
        scale: 1,
        rotation: 0,
        duration: hadDragged ? 0.9 : 0.35,
        ease: hadDragged ? "elastic.out(1, 0.55)" : "power2.out",
      });
    };

    let tpTl: gsap.core.Timeline | null = null;
    let heroVisible = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        heroVisible = entry.isIntersecting;
      },
      { threshold: 0.1 },
    );
    io.observe(hero);

    const clearTeleportArtifacts = () => {
      tpTl?.kill();
      tpTl = null;
      gsap.set(card, { clearProps: "clipPath", autoAlpha: 1, scale: 1, skewX: 0 });
      hero.querySelectorAll(".gh-ghost").forEach((el) => el.remove());
      card.querySelectorAll(".gh-scan").forEach((el) => el.remove());
    };

    const spawnGhost = () => {
      const hr = hero.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      const ghost = document.createElement("div");
      ghost.className = "gh-ghost";
      ghost.style.cssText =
        `left:${cr.left - hr.left}px;top:${cr.top - hr.top}px;` +
        `width:${cr.width}px;height:${cr.height}px;`;
      hero.appendChild(ghost);
      gsap
        .timeline({ onComplete: () => ghost.remove() })
        .to(ghost, { scaleY: 0.04, duration: 0.24, ease: "steps(5)", delay: 0.08 })
        .to(ghost, { scaleX: 0, autoAlpha: 0, duration: 0.16, ease: "steps(4)" });
    };

    const spawnScanBeam = () => {
      const beam = document.createElement("div");
      beam.className = "gh-scan";
      card.appendChild(beam);
      gsap.fromTo(
        beam,
        { top: "0%", autoAlpha: 1 },
        {
          top: "100%",
          autoAlpha: 0,
          duration: 0.36,
          ease: "steps(7)",
          onComplete: () => beam.remove(),
        },
      );
    };

    const [dragInstance] = Draggable.create(card, {
      type: "x,y",
      bounds: hero,
      inertia: true,
      edgeResistance: 0.65,
      zIndexBoost: false,
      dragClickables: false,
      clickableTest: (el) => Boolean(el.closest("a, button, [data-clickable='true']")),
      onPress() {
        clearTeleportArtifacts();
        dragging = true;
        moved = false;
        lastX = (gsap.getProperty(card, "x") as number) || 0;
        card.classList.add("dragging");
        hero.classList.add("dragging-card");
        gsap.to(card, {
          scale: 1.05,
          rotationX: 0,
          rotationY: 0,
          duration: 0.3,
          ease: "power3.out",
        });
      },
      onDrag() {
        moved = true;
        leanToMove();
      },
      onThrowUpdate: leanToMove,
      onRelease() {
        if (!this.tween || !this.tween.isActive()) finishDrop();
      },
      onDragEnd() {
        if (!this.tween || !this.tween.isActive()) finishDrop();
      },
      onThrowComplete: finishDrop,
      onClick(e: MouseEvent) {
        // on touch devices with no hover, a clean tap toggles the stats drawer
        if (window.matchMedia("(hover: none)").matches && !moved) {
          const t = e.target as HTMLElement | null;
          if (!t?.closest("a")) card.classList.toggle("open");
        }
      },
    });

    const onResize = () => dragInstance?.applyBounds(hero);
    window.addEventListener("resize", onResize);

    const mm = gsap.matchMedia();
    mm.add(
      {
        desktop: "(min-width: 901px)",
        mobile: "(max-width: 900px)",
      },
      (context) => {
        const isDesktop = Boolean(context.conditions?.desktop);

        const place = () => {
          if (!isDesktop) return;
          const hr = hero.getBoundingClientRect();
          const cr = card.getBoundingClientRect();
          const maxX = Math.max(16, hr.width - cr.width - 24);
          const maxY = Math.max(60, hr.height - cr.height - 90);
          const curLeft = cr.left - hr.left;
          const curTop = cr.top - hr.top;
          // pick a fresh spot noticeably away from current position
          let nextLeft = 24 + Math.random() * maxX;
          let nextTop = 90 + Math.random() * maxY;
          for (let attempt = 0; attempt < 4; attempt++) {
            if (Math.hypot(nextLeft - curLeft, nextTop - curTop) >= 160) break;
            nextLeft = 24 + Math.random() * maxX;
            nextTop = 90 + Math.random() * maxY;
          }
          gsap.set(card, {
            x: 0,
            y: 0,
            left: nextLeft,
            top: nextTop,
            right: "auto",
            bottom: "auto",
          });
          dragInstance?.update(true);
        };

        const teleport = () => {
          if (reduced || dragging || hovered || !heroVisible) return;
          clearTeleportArtifacts();
          spawnGhost();
          burstPx();

          tpTl = gsap
            .timeline({
              onComplete: () => {
                gsap.set(card, { clearProps: "clipPath" });
                tpTl = null;
              },
            })
            // 1. CRT horizontal-slit collapse
            .fromTo(
              card,
              { clipPath: "inset(0% 0% 0% 0%)" },
              {
                clipPath: "inset(48% 0% 48% 0%)",
                duration: 0.18,
                ease: "steps(5)",
              },
            )
            .to(card, {
              clipPath: "inset(48% 49% 48% 49%)",
              autoAlpha: 0,
              duration: 0.1,
              ease: "steps(3)",
              onComplete: place,
            })
            // 2. Snap open beam & unfold vertically with scanline pass
            .set(card, { autoAlpha: 1, clipPath: "inset(48% 49% 48% 49%)" })
            .to(card, {
              clipPath: "inset(48% 0% 48% 0%)",
              duration: 0.12,
              ease: "steps(3)",
            })
            .add(() => {
              spawnScanBeam();
              burstPx();
            })
            .to(card, {
              clipPath: "inset(0% 0% 0% 0%)",
              duration: 0.3,
              ease: "steps(6)",
            });
        };

        const timer = window.setInterval(teleport, 7000);
        return () => {
          window.clearInterval(timer);
          clearTeleportArtifacts();
          gsap.set(card, { clearProps: "x,y,left,top,right,bottom,rotation" });
          dragInstance?.update(true);
        };
      },
    );

    return () => {
      mm.revert();
      io.disconnect();
      window.removeEventListener("resize", onResize);
      clearTeleportArtifacts();
      dragInstance?.kill();
      card.removeEventListener("mousemove", onTilt);
      card.removeEventListener("mouseleave", onTiltEnd);
      card.removeEventListener("mouseenter", onHoverStart);
      card.removeEventListener("mouseleave", onHoverEnd);
    };
  }, []);

  const renderLine = (text: string, key: number) => (
    <span className="line" key={key} aria-hidden="true">
      {Array.from(text).map((ch, i) => (
        <span key={i} className="char" data-ch={ch}>
          {ch}
        </span>
      ))}
    </span>
  );

  return (
    <section className="hero" id="hero" ref={root}>
      <div className="container">
        <p className="hero-eyebrow">
          <span className="blink" aria-hidden="true" />
          <span className="hero-eyebrow-text">{gh.role} — {gh.location}</span>
        </p>

        <h1
          className="hero-title h-display"
          ref={titleRef}
          onMouseEnter={scramble}
          aria-label={heroHookLines.join(" ")}
        >
          {heroHookLines.map((line, i) => renderLine(line, i))}
        </h1>

        <p className="hero-sub">{heroDesc}</p>

        <div className="hero-ctas">
          <button
            className="btn btn-paper"
            onClick={() => scrollToSection("#about")}
            type="button"
          >
            <span className="nf" aria-hidden="true">&#xf061;</span>
            <span>what i do</span>
          </button>
          <a className="btn" href={GITHUB} target="_blank" rel="noreferrer">
            <span className="nf" aria-hidden="true">&#xf09b;</span>
            <span>my github</span>
          </a>
        </div>
      </div>

      {/* draggable, teleporting profile card — pfp only, info on hover.
          the card itself is a div so dragging never navigates; only the
          "open profile" row inside is a real link */}
      <div
        className="gh-card"
        ref={cardRef}
        data-cursor="drag"
        aria-label={`github profile: ${gh.handle}`}
      >
        <Image
          src={gh.avatar}
          alt={`github profile: ${gh.handle}`}
          width={320}
          height={320}
          draggable={false}
          priority
        />
        <div className="gh-info">
          <div className="gh-card-name">{gh.name}</div>
          <div className="gh-card-role">@{gh.handle} — {gh.bio}</div>
          <div className="gh-card-stats">
            <div className="gh-stat">
              <b>{gh.repos}</b>
              <span>repos</span>
            </div>
            <div className="gh-stat">
              <b>{gh.followers}</b>
              <span>followers</span>
            </div>
            <div className="gh-stat">
              <b>{gh.following}</b>
              <span>following</span>
            </div>
          </div>
          <a className="gh-card-link" href={GITHUB} target="_blank" rel="noreferrer" data-cursor="open">
            <span>open profile</span>
            <span className="nf" aria-hidden="true">&#xf08e;</span>
          </a>
        </div>
      </div>

      <div className="hero-marquee" aria-hidden="true">
        <span className="hero-marquee-track">
          {Array.from({ length: 2 }).map((_, i) => (
            <span key={i}>
              {"fullstack — pixel pusher — terminal enjoyer — bug whisperer — banjarmasin — "
                .repeat(3)}
            </span>
          ))}
        </span>
      </div>
    </section>
  );
}
