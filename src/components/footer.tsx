"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { ContactLinkData } from "@/src/components/contact";
import type { DinoRunner, GameState } from "./dino-runner";

export default function Footer({ links: dbLinks = [] }: { links?: ContactLinkData[] }) {
  // defer the clock to the client — prerendering forbids `new Date()` at render
  const [year, setYear] = useState<string>("");
  useEffect(() => setYear(String(new Date().getFullYear())), []);

  // ------- scrubbed pinned dino vault (ScrollTrigger pin + scrub + Locomotive snap) -------
  const footerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const vaultRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const railFillRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<GameState>("idle");
  const runnerRef = useRef<DinoRunner | null>(null);

  useEffect(() => {
    const footer = footerRef.current;
    const stage = stageRef.current;
    const vault = vaultRef.current;
    const inner = innerRef.current;
    const wrap = wrapRef.current;
    const fill = railFillRef.current;
    if (!footer || !stage || !vault || !inner || !wrap) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      vault.style.visibility = "visible";
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    const getVaultH = () => Math.max(120, inner.offsetHeight);

    let snapTimer = 0;
    let resetProgTimer = 0;
    let pointerDown = false;
    let programmatic = false;
    let destroyed = false;

    const cancelSnap = () => {
      window.clearTimeout(snapTimer);
    };

    const onPressStart = () => {
      pointerDown = true;
      programmatic = false;
      cancelSnap();
    };
    const onPressEnd = () => {
      pointerDown = false;
    };
    const onManualInput = () => {
      programmatic = false;
    };

    window.addEventListener("pointerdown", onPressStart, { passive: true });
    window.addEventListener("pointerup", onPressEnd, { passive: true });
    window.addEventListener("pointercancel", onPressEnd, { passive: true });
    window.addEventListener("touchstart", onPressStart, { passive: true });
    window.addEventListener("touchend", onPressEnd, { passive: true });
    window.addEventListener("touchcancel", onPressEnd, { passive: true });
    window.addEventListener("wheel", onManualInput, { passive: true });

    let ctx: gsap.Context | null = null;
    const initTimeout = window.setTimeout(() => {
      if (destroyed) return;
      ctx = gsap.context(() => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: footer,
            start: "bottom bottom",
            end: () => `+=${getVaultH()}`,
            pin: true,
            pinSpacing: true,
            scrub: 0.45,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const p = self.progress;
              if (p > 0.005) vault.style.visibility = "visible";

              if (p < 0.25 && runnerRef.current?.getPhase() === "run") {
                runnerRef.current.stop();
              }

              if (programmatic) return;

              cancelSnap();
              if (pointerDown || p <= 0.015 || p >= 0.985) return;

              snapTimer = window.setTimeout(() => {
                if (destroyed || pointerDown) return;
                const curP = self.progress;
                if (curP <= 0.015 || curP >= 0.985) return;
                const targetY = curP >= 0.35 ? self.end : self.start;
                programmatic = true;
                if (window.__loco) {
                  window.__loco.scrollTo(targetY, { offset: 0, duration: 0.55 });
                } else {
                  window.scrollTo({ top: targetY, behavior: "smooth" });
                }
                window.clearTimeout(resetProgTimer);
                resetProgTimer = window.setTimeout(() => {
                  programmatic = false;
                }, 650);
              }, 220);
            },
            onScrubComplete: (self) => {
              if (self.progress <= 0.005) vault.style.visibility = "hidden";
            },
          },
        });

        tl.fromTo(
          stage,
          { y: 0 },
          { y: () => -getVaultH(), ease: "none" },
          0,
        )
          .fromTo(
            vault,
            { clipPath: "inset(0% 0% 100% 0%)" },
            { clipPath: "inset(0% 0% 0% 0%)", ease: "none" },
            0,
          )
          .fromTo(
            wrap,
            { y: 22, autoAlpha: 0.35 },
            { y: 0, autoAlpha: 1, ease: "power1.out" },
            0.1,
          );

        if (fill) {
          tl.fromTo(fill, { scaleX: 0 }, { scaleX: 1, ease: "none" }, 0);
        }
      }, footer);

      window.__loco?.resize();
      ScrollTrigger.refresh();
    }, 0);

    let raf = 0;
    let prevInnerH = inner.offsetHeight;
    let prevStageH = stage.offsetHeight;
    const ro = new ResizeObserver(() => {
      const nextInnerH = inner.offsetHeight;
      const nextStageH = stage.offsetHeight;
      if (Math.abs(nextInnerH - prevInnerH) < 2 && Math.abs(nextStageH - prevStageH) < 2) return;
      prevInnerH = nextInnerH;
      prevStageH = nextStageH;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        window.__loco?.resize();
        ScrollTrigger.refresh();
      });
    });
    ro.observe(inner);
    ro.observe(stage);

    return () => {
      destroyed = true;
      window.clearTimeout(initTimeout);
      window.clearTimeout(snapTimer);
      window.clearTimeout(resetProgTimer);
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointerdown", onPressStart);
      window.removeEventListener("pointerup", onPressEnd);
      window.removeEventListener("pointercancel", onPressEnd);
      window.removeEventListener("touchstart", onPressStart);
      window.removeEventListener("touchend", onPressEnd);
      window.removeEventListener("touchcancel", onPressEnd);
      window.removeEventListener("wheel", onManualInput);
      ctx?.revert();
    };
  }, []);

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
    <footer className="footer" ref={footerRef}>
      <div className="footer-stage" ref={stageRef}>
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

        {/* Chrome Dino vault — scrubbed pinned drawer below the footer */}
        <div className="dino-vault" ref={vaultRef}>
          <div className="dino-vault-inner" ref={innerRef}>
            <div className="footer-game">
              <div className="dino-scrub-rail" aria-hidden="true">
                <span className="dino-scrub-fill" ref={railFillRef} />
              </div>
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
      </div>
    </footer>
  );
}
