"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import type { ContactLinkData } from "@/src/components/contact";
import type { DinoRunner, GameState } from "./dino-runner";

export default function Footer({ links: dbLinks = [] }: { links?: ContactLinkData[] }) {
  // defer the clock to the client — prerendering forbids `new Date()` at render
  const [year, setYear] = useState<string>("");
  useEffect(() => setYear(String(new Date().getFullYear())), []);

  // ------- buried dino -------
  // the page holds at the footer — keep scrolling and the dino simply
  // appears. no animations: it just opens
  const vaultRef = useRef<HTMLDivElement>(null);
  const unlockedRef = useRef(false);

  useEffect(() => {
    const atEnd = () =>
      window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 60;
    let acc = 0;
    let last = 0;
    const openedAtRef = { current: 0 };
    const openVault = () => {
      unlockedRef.current = true;
      openedAtRef.current = Date.now();
      const vault = vaultRef.current;
      if (!vault) return;
      const inner = vault.querySelector<HTMLElement>(".dino-vault-inner");
      const target = inner?.offsetHeight ?? 0;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!target || reduced) {
        vault.style.height = "auto";
        return;
      }
      // smooth reveal — the height glides open + scramble terminal status
      gsap.registerPlugin(ScrambleTextPlugin);
      gsap.killTweensOf(vault);
      const status = vault.querySelector<HTMLElement>(".dino-unlock-note");
      gsap.fromTo(
        vault,
        { height: vault.getBoundingClientRect().height },
        {
          height: target,
          duration: 0.55,
          ease: "power2.out",
          onComplete: () => {
            vault.style.height = "auto";
          },
        },
      );
      if (status) {
        gsap.fromTo(
          status,
          { scrambleText: { text: "// ...", chars: "01x#*" } },
          {
            scrambleText: {
              text: "// secret unlocked — space or tap to jump",
              chars: "lowerCase",
              speed: 0.7,
            },
            duration: 0.65,
            delay: 0.15,
          },
        );
      }
    };
    // scroll up away from the end → bury it again (it can be re-dug).
    // the close glides too — an instant 440→0 jump is what read as jerky
    const closeVault = () => {
      unlockedRef.current = false;
      acc = 0;
      const vault = vaultRef.current;
      if (!vault) return;
      const current = vault.getBoundingClientRect().height;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!current || reduced) {
        vault.style.height = "0px";
        return;
      }
      gsap.killTweensOf(vault);
      gsap.fromTo(
        vault,
        { height: current },
        {
          height: 0,
          duration: 0.45,
          ease: "power2.inOut",
          onComplete: () => {
            vault.style.height = "0px";
          },
        },
      );
    };
    const bump = (delta: number) => {
      if (unlockedRef.current) return;
      if (!atEnd()) {
        acc = 0;
        return;
      }
      const now = Date.now();
      if (now - last > 3000) acc = 0;
      last = now;
      acc += delta;
      // ~4 wheel notches of "nothing is happening" before it gives in
      if (acc > 420) openVault();
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 0) bump(e.deltaY);
    };
    // keyboard scrolling counts too — space / page down / arrow down
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "PageDown" || e.code === "ArrowDown") bump(160);
    };
    // re-bury only once the whole footer has scrolled out of view — a
    // small scroll up inside/around the footer must keep it open
    const footerEl = document.querySelector<HTMLElement>("footer");
    const onScroll = () => {
      if (!unlockedRef.current) return;
      if (Date.now() - openedAtRef.current < 1500) return;
      const footerTop = footerEl?.offsetTop ?? 0;
      // the viewport's bottom edge is above the footer's top = passed it
      if (window.scrollY + window.innerHeight < footerTop) closeVault();
    };
    let touchY = 0;
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? 0;
      if (touchY - y > 0) bump(touchY - y);
      touchY = y;
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<GameState>("idle");
  const runnerRef = useRef<DinoRunner | null>(null);

  const toTop = () => {
    if (window.__loco) window.__loco.scrollTo(0);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ------- Chrome Dino Game (Lazy Loaded on Scroll / Interaction) -------
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    let disposed = false;
    let runner: DinoRunner | null = null;

    const init = async () => {
      if (disposed || runner) return;
      const { DinoRunner: RunnerClass } = await import("./dino-runner");
      if (disposed || !canvasRef.current) return;
      runner = new RunnerClass({
        canvas,
        onPhaseChange: (nextPhase) => setPhase(nextPhase),
      });
      runnerRef.current = runner;
    };

    // Pre-initialize when footer is within 400px of viewport
    const initObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          init();
          initObserver.disconnect();
        }
      },
      { rootMargin: "400px" }
    );
    initObserver.observe(wrap);

    // Viewport visibility observer: pause loop when footer is offscreen
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting && runner?.getPhase() === "run") {
          runner.stop();
        }
      },
      { threshold: 0.15 }
    );
    io.observe(wrap);

    // Tab visibility: pause when tab loses focus
    const onVis = () => {
      if (document.hidden && runner?.getPhase() === "run") {
        runner.stop();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    // Keyboard controls
    const onKey = (e: KeyboardEvent) => {
      if (!runner) return;
      if (e.code === "Space" || e.code === "ArrowUp") {
        if (runner.getPhase() === "run") {
          e.preventDefault();
          runner.jump();
        }
      } else if (e.code === "Enter") {
        if (runner.getPhase() === "over") {
          e.preventDefault();
          runner.start();
        }
      }
    };
    window.addEventListener("keydown", onKey);

    // Pointer / touch control on canvas
    const onPointer = () => {
      if (runner?.getPhase() === "run") {
        runner.jump();
      }
    };
    canvas.addEventListener("pointerdown", onPointer);

    return () => {
      disposed = true;
      initObserver.disconnect();
      io.disconnect();
      runner?.destroy();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  const ICONS: Record<string, string> = {
    github: "\uf09b",
    instagram: "\uf16d",
    reddit: "\uf1a1",
    whatsapp: "\uf232",
    email: "\uf0e0",
    linkedin: "\uf0e1",
    x: "\ue61b",
    youtube: "\uf167",
    tiktok: "\ue07b",
    discord: "\uf392",
  };
  const socials = dbLinks.map((l) => ({
    href: l.url,
    icon: ICONS[l.platform] ?? "\uf02d",
    label: l.platform,
  }));

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-bottom">
          <span>© {year} bram — no rights reserved, just pixels</span>
          {/* contact row — socials + back-to-top grouped on the right
              (desktop); on mobile they split into stacked rows */}
          <div className="footer-right">
            <div className="footer-socials">
              {socials.map((s) => (
                <a
                  key={s.label}
                  className="social-btn"
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={s.label}
                  title={s.label}
                >
                  <span className="nf" aria-hidden="true">
                    {s.icon}
                  </span>
                </a>
              ))}
            </div>
            <button
              className="btn to-top"
              type="button"
              onClick={toTop}
              style={{ padding: "0.5rem 0.9rem", fontSize: "0.68rem" }}
            >
              <span className="nf" aria-hidden="true">&#xf062;</span>
              <span>back to top</span>
            </button>
          </div>
        </div>
      </div>

        {/* Chrome Dino game — buried: the page holds at the footer and
            only continued scrolling reveals it (no animations) */}
        <div className="dino-vault" ref={vaultRef}>
          <div className="dino-vault-inner">
            <div className="footer-game">
        <p className="dino-unlock-note">{"// secret unlocked — space or tap to jump"}</p>
        <div className="dino-wrap" ref={wrapRef} data-cursor="jump">
          <canvas ref={canvasRef} aria-label="chrome dino game" />
          {phase !== "run" && (
            <div className="dino-overlay">
              {phase === "idle" ? (
                <button
                  className="btn btn-paper"
                  type="button"
                  onClick={async () => {
                    if (!runnerRef.current) {
                      const { DinoRunner: RunnerClass } = await import("./dino-runner");
                      if (canvasRef.current) {
                        const r = new RunnerClass({
                          canvas: canvasRef.current,
                          onPhaseChange: (p) => setPhase(p),
                        });
                        runnerRef.current = r;
                        r.start();
                        return;
                      }
                    }
                    runnerRef.current?.start();
                  }}
                >
                  <span className="nf" aria-hidden="true">&#xf04b;</span>
                  <span>play</span>
                </button>
              ) : (
                <div className="dino-overlay-row">
                  <button
                    className="btn btn-paper"
                    type="button"
                    onClick={() => runnerRef.current?.start()}
                  >
                    <span className="nf" aria-hidden="true">&#xf021;</span>
                    <span>retry</span>
                  </button>
                  <button
                    className="btn"
                    type="button"
                    onClick={() => runnerRef.current?.stop()}
                  >
                    <span className="nf" aria-hidden="true">&#xf04d;</span>
                    <span>stop playing</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
