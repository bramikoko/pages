"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { createClient, supabaseEnvReady } from "@/lib/supabase/client";
import {
  animateWinClose,
  animateWinOpen,
  createWinDraggable,
  getWinBounds,
} from "@/src/lib/win-fx";
import { ArchText, SecLabel } from "./arch-text";

export type Testi = {
  id: string;
  name: string;
  role: string | null;
  message: string;
  rating: number | null;
};

const STAR = "\uf005";

function StarRow({ value, size }: { value: number | null; size?: string }) {
  const v = value ?? 0;
  return (
    <span className="stars" aria-label={`${v} out of 5 stars`} style={size ? { fontSize: size } : undefined}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`nf ${n <= v ? "" : "off"}`} aria-hidden="true">
          {STAR}
        </span>
      ))}
    </span>
  );
}

export default function Testimony({ initial }: { initial: Testi[] }) {
  const list = initial;
  const empty = list.length === 0;

  const [rating, setRating] = useState(0);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "err" | "idle"; msg: string }>({
    kind: "idle",
    msg: "",
  });
  const [mounted, setMounted] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const active = activeIndex !== null ? (list[activeIndex] ?? null) : null;

  const sectionRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const winRef = useRef<HTMLDivElement>(null);
  const winBackdropRef = useRef<HTMLDivElement>(null);
  const quoteRef = useRef<HTMLQuoteElement>(null);
  const dragInstRef = useRef<ReturnType<typeof createWinDraggable> | null>(null);
  const topTweenRef = useRef<gsap.core.Tween | null>(null);
  const botTweenRef = useRef<gsap.core.Tween | null>(null);
  const hoveredRowRef = useRef<"top" | "bot" | null>(null);
  const modalOpenRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // marquee velocity sync — both testimonial rivers accelerate & reverse with scroll momentum
  useEffect(() => {
    if (empty) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sec = sectionRef.current;
    if (!sec) return;
    gsap.registerPlugin(ScrollTrigger);

    let resetTimer = 0;
    const ctx = gsap.context(() => {
      const topTrack = sec.querySelector<HTMLElement>(".t-track:not(.reverse)");
      const botTrack = sec.querySelector<HTMLElement>(".t-track.reverse");
      const tweens: gsap.core.Tween[] = [];

      if (topTrack) {
        const t = gsap.fromTo(
          topTrack,
          { xPercent: 0 },
          { xPercent: -50, duration: 48, ease: "none", repeat: -1 },
        );
        topTweenRef.current = t;
        tweens.push(t);
      }
      if (botTrack) {
        const b = gsap.fromTo(
          botTrack,
          { xPercent: -50 },
          { xPercent: 0, duration: 48, ease: "none", repeat: -1 },
        );
        botTweenRef.current = b;
        tweens.push(b);
      }
      if (!tweens.length) return;

      ScrollTrigger.create({
        trigger: sec,
        start: "top bottom",
        end: "bottom top",
        onUpdate: (self) => {
          if (modalOpenRef.current) return;
          const vel = self.getVelocity();
          if (Math.abs(vel) < 15) return;
          const boost = gsap.utils.clamp(-5, 5, 1 + vel / 260);
          if (topTweenRef.current && hoveredRowRef.current !== "top") {
            gsap.to(topTweenRef.current, { timeScale: boost, duration: 0.18, overwrite: true });
          }
          if (botTweenRef.current && hoveredRowRef.current !== "bot") {
            gsap.to(botTweenRef.current, { timeScale: boost, duration: 0.18, overwrite: true });
          }
          window.clearTimeout(resetTimer);
          resetTimer = window.setTimeout(() => {
            if (topTweenRef.current && hoveredRowRef.current !== "top" && !modalOpenRef.current) {
              gsap.to(topTweenRef.current, {
                timeScale: 1,
                duration: 0.7,
                ease: "power2.out",
                overwrite: true,
              });
            }
            if (botTweenRef.current && hoveredRowRef.current !== "bot" && !modalOpenRef.current) {
              gsap.to(botTweenRef.current, {
                timeScale: 1,
                duration: 0.7,
                ease: "power2.out",
                overwrite: true,
              });
            }
          }, 120);
        },
      });
    }, sec);

    return () => {
      window.clearTimeout(resetTimer);
      topTweenRef.current = null;
      botTweenRef.current = null;
      ctx.revert();
    };
  }, [empty]);

  const setRowHover = useCallback((row: "top" | "bot", hovered: boolean, pointerType?: string) => {
    if (pointerType === "touch") return;
    if (hovered) {
      hoveredRowRef.current = row;
      const tween = row === "top" ? topTweenRef.current : botTweenRef.current;
      if (tween) gsap.to(tween, { timeScale: 0, duration: 0.28, ease: "power2.out", overwrite: true });
    } else {
      if (hoveredRowRef.current === row) hoveredRowRef.current = null;
      if (!modalOpenRef.current) {
        const tween = row === "top" ? topTweenRef.current : botTweenRef.current;
        if (tween) gsap.to(tween, { timeScale: 1, duration: 0.5, ease: "power2.out", overwrite: true });
      }
    }
  }, []);

  const openTesti = useCallback((index: number) => {
    const win = winRef.current;
    const bd = winBackdropRef.current;
    if (!win) return;
    setActiveIndex(index);
    modalOpenRef.current = true;
    if (topTweenRef.current) {
      gsap.to(topTweenRef.current, { timeScale: 0, duration: 0.25, ease: "power2.out", overwrite: true });
    }
    if (botTweenRef.current) {
      gsap.to(botTweenRef.current, { timeScale: 0, duration: 0.25, ease: "power2.out", overwrite: true });
    }
    window.__loco?.stop();
    window.requestAnimationFrame(() => {
      const body = win.querySelector<HTMLElement>(".win-body");
      if (body) body.scrollTop = 0;
      animateWinOpen(win, bd, dragInstRef.current);
      win.querySelector("button")?.focus();
    });
  }, []);

  const closeTesti = useCallback(() => {
    const win = winRef.current;
    const bd = winBackdropRef.current;
    if (!win) return;
    modalOpenRef.current = false;
    hoveredRowRef.current = null;
    animateWinClose(win, bd, () => setActiveIndex(null));
    window.__loco?.start();
    if (topTweenRef.current) {
      gsap.to(topTweenRef.current, { timeScale: 1, duration: 0.55, ease: "power2.out", overwrite: true });
    }
    if (botTweenRef.current) {
      gsap.to(botTweenRef.current, { timeScale: 1, duration: 0.55, ease: "power2.out", overwrite: true });
    }
  }, []);

  const stepTesti = useCallback(
    (delta: number) => {
      if (activeIndex === null || list.length <= 1) return;
      const nextIdx = (activeIndex + delta + list.length) % list.length;
      const nextItem = list[nextIdx];
      setActiveIndex(nextIdx);
      window.requestAnimationFrame(() => {
        const win = winRef.current;
        if (!win) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduced) return;
        gsap.registerPlugin(ScrambleTextPlugin);
        const titleEl = win.querySelector<HTMLElement>(".win-title-text");
        if (titleEl && nextItem) {
          const titleTxt = `${nextItem.name}.msg`;
          gsap.fromTo(
            titleEl,
            { scrambleText: { text: "", chars: "01x#*_" } },
            { scrambleText: { text: titleTxt, chars: "lowerCase", speed: 0.8 }, duration: 0.36, overwrite: "auto" },
          );
        }
        if (quoteRef.current) {
          gsap.fromTo(
            quoteRef.current,
            { y: delta > 0 ? 10 : -10, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.28, ease: "power2.out", overwrite: "auto" },
          );
        }
      });
    },
    [activeIndex, list],
  );

  // draggable detail modal — runs when portal mounts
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
      if (activeIndex === null) return;
      if (e.key === "Escape") closeTesti();
      else if (e.key === "ArrowRight") stepTesti(1);
      else if (e.key === "ArrowLeft") stepTesti(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, closeTesti, stepTesti]);

  // keep the two marquee rows locked to the form's vertical center,
  // whatever the heading above it does to the layout
  useEffect(() => {
    const align = () => {
      const b = backdropRef.current;
      const f = formRef.current;
      if (!b || !f) return;
      // on phones the marquee sits below the form in normal flow —
      // no centering transform needed
      if (window.innerWidth <= 640) {
        b.style.transform = "";
        return;
      }
      const fr = f.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      const dy = (fr.top + fr.height / 2) - (br.top + br.height / 2);
      b.style.transform = `translateY(${dy}px)`;
    };
    align();
    window.addEventListener("resize", align);
    window.addEventListener("load", align);
    // webfonts swap + dynamic content change the form's height after the
    // first paint — recenter whenever either box actually resizes
    document.fonts?.ready.then(align);
    const ro = new ResizeObserver(align);
    if (formRef.current) ro.observe(formRef.current);
    if (backdropRef.current) ro.observe(backdropRef.current);
    const t = window.setTimeout(align, 600); // after webfonts settle
    return () => {
      window.removeEventListener("resize", align);
      window.removeEventListener("load", align);
      window.clearTimeout(t);
      ro.disconnect();
    };
  }, []);

  // submit lands in the supabase `testimonials` table with approved =
  // false — it shows up in /admin for review before going public
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const payload = {
      name: String(fd.get("name") || "").trim(),
      role: String(fd.get("role") || "").trim() || null,
      message: String(fd.get("message") || "").trim(),
      rating: rating > 0 ? rating : null,
      approved: false,
    };
    if (!payload.name || !payload.message) return;
    if (!supabaseEnvReady) {
      setStatus({ kind: "err", msg: "// form offline — the backend isn't wired yet." });
      return;
    }
    setSending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("testimonials").insert(payload);
      if (error) throw error;
      form.reset();
      setRating(0);
      setStatus({ kind: "ok", msg: "// thanks! it lands after a quick review." });
    } catch {
      setStatus({ kind: "err", msg: "// failed to send — try again in a bit." });
    } finally {
      setSending(false);
    }
  };

  // the track loops by translating -50%, so it must be two identical
  // halves and each half alone must be wider than any viewport — or a
  // gap shows at the right edge when the list is short
  const perHalf = Math.max(list.length, Math.ceil(2560 / 420));
  const half = Array.from({ length: perHalf }, (_, i) => ({
    item: list[i % list.length],
    index: i % list.length,
  }));
  const row = [
    ...half.map((entry, idx) => ({ ...entry, dup: idx >= list.length })),
    ...half.map((entry) => ({ ...entry, dup: true })),
  ];

  const card = (
    entry: { item: Testi; index: number; dup: boolean },
    key: string,
    rowKind: "top" | "bot",
  ) => {
    const t = entry.item;
    return (
      <button
        type="button"
        className="testi-card"
        key={key}
        data-cursor="read"
        aria-label={`read testimonial from ${t.name}`}
        aria-hidden={entry.dup || rowKind === "bot"}
        tabIndex={entry.dup || rowKind === "bot" ? -1 : undefined}
        onPointerEnter={(e) => setRowHover(rowKind, true, e.pointerType)}
        onPointerLeave={(e) => setRowHover(rowKind, false, e.pointerType)}
        onClick={() => openTesti(entry.index)}
      >
        <StarRow value={t.rating ?? 5} />
        <p className="msg">
          <span className="nf" aria-hidden="true">&#xf075;</span> {t.message}
        </p>
        <div className="who">
          <b>{t.name}</b>
          {t.role && <span>— {t.role}</span>}
          <span className="nf testi-read-ico" aria-hidden="true">&#xf061;</span>
        </div>
      </button>
    );
  };

  return (
    <section className="testimony" id="testimony" ref={sectionRef}>
      {/* two endless card rivers running behind the form, opposite
          directions, fading out at both edges — clustered center-stage,
          exactly behind the form */}
      {!empty && (
        <div className="t-backdrop" ref={backdropRef}>
          <div className="t-backdrop-inner" data-depth="-48" data-depth-desktop>
            <div className="t-marquee">
              <div className="t-track">
                {row.map((entry, i) => card(entry, `top-${i}`, "top"))}
              </div>
            </div>
            <div className="t-marquee">
              <div className="t-track reverse">
                {row.map((entry, i) => card(entry, `bot-${i}`, "bot"))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="container">
        <SecLabel index="04" label="testimony" />
        <div className="depth-layer" data-depth="-8">
          <h2
            className="h-display"
            style={{ fontSize: "clamp(2rem, 5vw, 3.6rem)" }}
            data-reveal
            data-arch="24"
            aria-label="words from others"
          >
            <ArchText
              segments={[
                { text: "words from " },
                { text: "others", className: "outline" },
              ]}
            />
          </h2>
        </div>

        <div className="depth-layer" data-depth="36" data-tilt-card>
          <form className="testi-form" ref={formRef} onSubmit={submit}>
          <h3>worked with me?</h3>
          <p className="form-note">
            drop a few words. every submission waits for my approval before it
            shows up here — no bots on my wall.
          </p>
          <div className="field">
            <label htmlFor="t-name">name</label>
            <input id="t-name" name="name" required maxLength={60} />
          </div>
          <div className="field">
            <label htmlFor="t-role">role (optional)</label>
            <input id="t-role" name="role" maxLength={60} />
          </div>
          <div className="field">
            <label htmlFor="t-msg">message</label>
            <textarea
              id="t-msg"
              name="message"
              required
              maxLength={280}
            />
          </div>
          <div className="field">
            <label id="rating-label">rating</label>
            <div className="stars" role="radiogroup" aria-labelledby="rating-label">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  className={n <= rating ? "on" : ""}
                  onClick={() => setRating(n)}
                >
                  {STAR}
                </button>
              ))}
            </div>
          </div>
          <button className="btn btn-paper" type="submit" disabled={sending}>
            <span className="nf" aria-hidden="true">&#xf0e0;</span>
            <span>{sending ? "sending..." : "drop it"}</span>
          </button>
            <p className={`form-status ${status.kind}`} role="status">
              {status.msg}
            </p>
          </form>
        </div>
      </div>

      {/* detailed testimonial modal — portaled to <body> above drawers/nav */}
      {mounted &&
        createPortal(
          <>
            <div
              className="win-backdrop"
              ref={winBackdropRef}
              onClick={closeTesti}
              aria-hidden="true"
            />

            <div
              className="win testi-win"
              ref={winRef}
              role="dialog"
              aria-modal="true"
              aria-label={active ? `testimonial from ${active.name}` : "testimonial details"}
              aria-hidden={!active}
            >
              <div className="win-bar px-dots" data-cursor="drag">
                <span className="win-title">
                  <span className="nf" aria-hidden="true">&#xf075;</span>{" "}
                  <span
                    className="win-title-text"
                    data-title={active ? `${active.name}.msg` : "testimony.msg"}
                  >
                    {active ? `${active.name}.msg` : "testimony.msg"}
                  </span>
                </span>
                <button className="pop-close" type="button" onClick={closeTesti}>
                  <span className="nf" aria-hidden="true">&#xf00d;</span> <span>close</span>
                </button>
              </div>

              <div className="win-body testi-win-body" data-lenis-prevent>
                {active && (
                  <>
                    <div className="testi-win-head">
                      <span className="testi-win-ico nf" aria-hidden="true">&#xf075;</span>
                      <div className="testi-win-author">
                        <h3 className="testi-win-name">{active.name}</h3>
                        <p className="testi-win-role">
                          {active.role ? active.role : "verified submission"}
                        </p>
                      </div>
                      <div className="testi-win-rating">
                        <StarRow value={active.rating ?? 5} size="0.92rem" />
                      </div>
                    </div>

                    <blockquote className="testi-win-quote" ref={quoteRef}>
                      <span className="testi-win-qmark" aria-hidden="true">&ldquo;</span>
                      <p>{active.message}</p>
                    </blockquote>

                    {list.length > 1 && activeIndex !== null && (
                      <div className="testi-win-foot">
                        <span className="testi-win-idx">
                          [{String(activeIndex + 1).padStart(2, "0")}/
                          {String(list.length).padStart(2, "0")}]
                        </span>
                        <div className="testi-win-nav">
                          <button
                            type="button"
                            className="bl-chip"
                            onClick={() => stepTesti(-1)}
                          >
                            <span className="nf" aria-hidden="true">&#xf060;</span> prev
                          </button>
                          <button
                            type="button"
                            className="bl-chip"
                            onClick={() => stepTesti(1)}
                          >
                            next <span className="nf" aria-hidden="true">&#xf061;</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </>,
          document.body,
        )}
    </section>
  );
}
