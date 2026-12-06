"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Draggable } from "gsap/Draggable";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import type { BlogPostData } from "@/src/app/page";
import {
  animateWinClose,
  animateWinOpen,
  createWinDraggable,
  getWinBounds,
} from "@/src/lib/win-fx";
import { ArchText, SecLabel } from "./arch-text";

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bl-hl">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export default function Blog({ posts }: { posts: BlogPostData[] }) {
  const rootRef = useRef<HTMLElement>(null);
  const listWinRef = useRef<HTMLDivElement>(null);
  const detailWinRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const listDragRef = useRef<Draggable | null>(null);
  const detailDragRef = useRef<Draggable | null>(null);

  const [listOpen, setListOpen] = useState(false);
  const [activePost, setActivePost] = useState<BlogPostData | null>(null);
  const [fromList, setFromList] = useState(false);

  // filters inside blog.list
  const [query, setQuery] = useState("");
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [periodFilter, setPeriodFilter] = useState("all");
  const [exactDate, setExactDate] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  // portal modals to <body> so they stack above nav and section contexts
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // derive date filter chips (months yyyy-mm if concise, else years yyyy)
  const dateChips = useMemo(() => {
    const months = Array.from(
      new Set(posts.map((p) => p.date.slice(0, 7)).filter((d) => /^\d{4}-\d{2}$/.test(d))),
    ).sort((a, b) => b.localeCompare(a));
    if (months.length > 1 && months.length <= 6) return months;
    const years = Array.from(
      new Set(posts.map((p) => p.date.slice(0, 4)).filter((d) => /^\d{4}$/.test(d))),
    ).sort((a, b) => b.localeCompare(a));
    return years;
  }, [posts]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return posts
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.date.toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [posts, query]);

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (exactDate && !p.date.startsWith(exactDate)) return false;
      if (periodFilter !== "all" && !p.date.startsWith(periodFilter)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.date.toLowerCase().includes(q) ||
        p.body.some((par) => par.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) =>
      sortOrder === "newest" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
    );
  }, [posts, query, periodFilter, exactDate, sortOrder]);

  const openList = useCallback((keepBackdrop = false) => {
    const win = listWinRef.current;
    const bd = keepBackdrop ? null : backdropRef.current;
    if (!win) return;
    setListOpen(true);
    window.__loco?.stop();
    animateWinOpen(win, bd, listDragRef.current);
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (fine) {
      win.querySelector<HTMLElement>("input, button")?.focus();
    } else {
      win.querySelector<HTMLElement>(".pop-close")?.focus();
    }
  }, []);

  const closeList = useCallback((keepBackdrop = false) => {
    const win = listWinRef.current;
    const bd = keepBackdrop ? null : backdropRef.current;
    if (!win) return;
    setSuggestOpen(false);
    setListOpen(false);
    animateWinClose(win, bd);
    if (!keepBackdrop) window.__loco?.start();
  }, []);

  const openDetail = useCallback((post: BlogPostData, openedFromList = false) => {
    const win = detailWinRef.current;
    const bd = openedFromList ? null : backdropRef.current;
    if (!win) return;
    setActivePost(post);
    setFromList(openedFromList);
    window.__loco?.stop();
    window.requestAnimationFrame(() => {
      const body = win.querySelector<HTMLElement>(".win-body");
      if (body) body.scrollTop = 0;
      animateWinOpen(win, bd, detailDragRef.current);
      win.querySelector("button")?.focus();
    });
  }, []);

  const closeDetail = useCallback((returnToList = false) => {
    const win = detailWinRef.current;
    const bd = returnToList ? null : backdropRef.current;
    if (!win) return;
    animateWinClose(win, bd, () => setActivePost(null));
    if (returnToList) {
      openList(true);
    } else {
      window.__loco?.start();
      setFromList(false);
    }
  }, [openList]);

  const openPostFromList = useCallback(
    (post: BlogPostData) => {
      closeList(true);
      openDetail(post, true);
    },
    [closeList, openDetail],
  );

  // stepped shutter panel reveal + ScrambleText decode on blog index & date
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sec = rootRef.current;
    if (!sec) return;
    gsap.registerPlugin(ScrollTrigger, ScrambleTextPlugin);

    const ctx = gsap.context(() => {
      const panel = sec.querySelector<HTMLElement>(".blog-panel");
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

      sec.querySelectorAll<HTMLElement>(".blog-row").forEach((row, i) => {
        const idxEl = row.querySelector<HTMLElement>(".blog-index");
        const dateEl = row.querySelector<HTMLElement>(".blog-date");
        const idxTxt = idxEl?.textContent || "";
        const dateTxt = dateEl?.textContent || "";
        ScrollTrigger.create({
          trigger: row,
          start: "top 90%",
          once: true,
          onEnter: () => {
            if (idxEl && idxTxt) {
              gsap.fromTo(
                idxEl,
                { scrambleText: { text: "000", chars: "0123456789" } },
                {
                  scrambleText: { text: idxTxt, chars: "0123456789", speed: 0.7 },
                  duration: 0.45,
                  delay: i * 0.05,
                },
              );
            }
            if (dateEl && dateTxt) {
              gsap.fromTo(
                dateEl,
                { scrambleText: { text: "----.--.--", chars: "0123456789-" } },
                {
                  scrambleText: { text: dateTxt, chars: "0123456789-", speed: 0.65 },
                  duration: 0.55,
                  delay: i * 0.05 + 0.06,
                },
              );
            }
          },
        });
      });
    }, sec);

    return () => ctx.revert();
  }, [posts]);

  // dragging by title bar with InertiaPlugin momentum — runs when portal mounts
  useEffect(() => {
    if (!mounted) return;
    const lw = listWinRef.current;
    const lBar = lw?.querySelector<HTMLElement>(".win-bar");
    const dw = detailWinRef.current;
    const dBar = dw?.querySelector<HTMLElement>(".win-bar");
    const cleanups: Array<() => void> = [];

    if (lw && lBar) {
      const inst = createWinDraggable(lw, lBar);
      listDragRef.current = inst;
      const onResize = () => inst.applyBounds(getWinBounds(lw));
      window.addEventListener("resize", onResize);
      cleanups.push(() => {
        window.removeEventListener("resize", onResize);
        inst.kill();
        listDragRef.current = null;
      });
    }

    if (dw && dBar) {
      const inst = createWinDraggable(dw, dBar);
      detailDragRef.current = inst;
      const onResize = () => inst.applyBounds(getWinBounds(dw));
      window.addEventListener("resize", onResize);
      cleanups.push(() => {
        window.removeEventListener("resize", onResize);
        inst.kill();
        detailDragRef.current = null;
      });
    }

    return () => cleanups.forEach((fn) => fn());
  }, [mounted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (activePost) closeDetail(false);
      else if (listOpen) closeList(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activePost, listOpen, closeDetail, closeList]);

  const resetFilters = () => {
    setQuery("");
    setPeriodFilter("all");
    setExactDate("");
    setSortOrder("newest");
    setSuggestOpen(false);
  };

  return (
    <section className="blog" id="blog" ref={rootRef}>
      <div className="container">
        <SecLabel index="03" label="blog" />
        <div className="depth-layer" data-depth="-8">
          <h2
            className="h-display"
            style={{ fontSize: "clamp(2rem, 5vw, 3.6rem)" }}
            data-reveal
            data-arch="24"
            aria-label="notes from the terminal"
          >
            <ArchText
              segments={[
                { text: "notes from the " },
                { text: "terminal", className: "outline" },
              ]}
            />
          </h2>
        </div>

        <div className="depth-layer" data-depth="34" data-tilt-card>
          <div className="blog-panel">
            <div className="blog-panel-bar px-dots">
              <span className="blog-panel-title">
                <span className="nf" aria-hidden="true">&#xf02d;</span> blog.index
              </span>
              <span className="blog-panel-meta">
                [{posts.length} {posts.length === 1 ? "post" : "posts"}]
              </span>
            </div>

            <div className="blog-list">
              {posts.length === 0 && (
                <div className="drawer-empty">
                  <p className="empty-title">no posts yet</p>
                  <p className="small">the terminal is warming up — first entry soon.</p>
                </div>
              )}
              {posts.map((p, i) => (
                <button
                  className="blog-row"
                  key={p.id}
                  type="button"
                  data-reveal
                  data-cursor="read"
                  onClick={() => openDetail(p, false)}
                >
                  <span className="blog-index" aria-hidden="true">
                    {String(i + 1).padStart(3, "0")}
                  </span>
                  <span className="blog-date">{p.date}</span>
                  <span className="blog-main">
                    <span className="blog-title">{p.title}</span>
                    <span className="blog-excerpt">{p.excerpt}</span>
                  </span>
                  <span className="blog-go nf" aria-hidden="true">&#xf0c1;</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="blog-actions" data-depth="40">
          <button
            className="btn"
            type="button"
            data-cursor="open"
            onClick={() => openList(false)}
          >
            <span className="nf" aria-hidden="true">&#xf02d;</span>
            <span>see more</span>
          </button>
        </div>
      </div>

      {/* modals portaled to <body> so they stack cleanly above nav and section contexts */}
      {mounted &&
        createPortal(
          <>
            <div
              className="win-backdrop"
              ref={backdropRef}
              onClick={() => {
                if (activePost) closeDetail(false);
                else if (listOpen) closeList(false);
              }}
              aria-hidden="true"
            />

            {/* 1. Blog List Modal (via "see more") — search, suggestions, date filter */}
            <div
              className="win blog-list-win"
              ref={listWinRef}
              role="dialog"
              aria-modal="true"
              aria-label="blog archive"
              aria-hidden={!listOpen}
            >
              <div className="win-bar px-dots" data-cursor="drag">
                <span className="win-title">
                  <span className="nf" aria-hidden="true">&#xf02d;</span>{" "}
                  <span className="win-title-text" data-title="blog.archive">
                    blog.archive
                  </span>
                  <span className="bl-count">
                    [{filteredPosts.length}/{posts.length}]
                  </span>
                </span>
                <button
                  className="pop-close"
                  type="button"
                  onClick={() => closeList(false)}
                >
                  <span className="nf" aria-hidden="true">&#xf00d;</span> <span>close</span>
                </button>
              </div>

              <div className="bl-controls">
                <div className="bl-search-wrap">
                  <span className="nf bl-search-ico" aria-hidden="true">&#xf002;</span>
                  <input
                    className="bl-search"
                    type="search"
                    placeholder="search title, topic, or date..."
                    value={query}
                    aria-label="search blog posts"
                    aria-autocomplete="list"
                    onFocus={() => setSuggestOpen(true)}
                    onBlur={() => window.setTimeout(() => setSuggestOpen(false), 120)}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSuggestOpen(true);
                    }}
                  />
                  {query && (
                    <button
                      type="button"
                      className="bl-clear"
                      aria-label="clear search"
                      onClick={() => {
                        setQuery("");
                        setSuggestOpen(false);
                      }}
                    >
                      <span className="nf" aria-hidden="true">&#xf00d;</span>
                    </button>
                  )}

                  {suggestOpen && suggestions.length > 0 && (
                    <ul className="bl-suggest" role="listbox" aria-label="search suggestions">
                      {suggestions.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            className="bl-suggest-item"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setQuery(s.title);
                              setSuggestOpen(false);
                            }}
                          >
                            <span className="bl-suggest-date">{s.date}</span>
                            <span className="bl-suggest-title">
                              <HighlightMatch text={s.title} query={query} />
                            </span>
                            <span className="bl-suggest-hint">↵ match</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="bl-filters">
                  <div className="bl-chips" role="group" aria-label="filter by date period">
                    <button
                      type="button"
                      className={`bl-chip${periodFilter === "all" ? " on" : ""}`}
                      onClick={() => setPeriodFilter("all")}
                    >
                      all
                    </button>
                    {dateChips.map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={`bl-chip${periodFilter === d ? " on" : ""}`}
                        onClick={() => setPeriodFilter((cur) => (cur === d ? "all" : d))}
                      >
                        {d}
                      </button>
                    ))}
                  </div>

                  <div className="bl-filter-right">
                    <input
                      type="date"
                      className="bl-date-input"
                      value={exactDate}
                      aria-label="filter by exact date"
                      onChange={(e) => setExactDate(e.target.value)}
                    />
                    {exactDate && (
                      <button
                        type="button"
                        className="bl-chip"
                        onClick={() => setExactDate("")}
                        title="clear exact date"
                      >
                        clear
                      </button>
                    )}
                    <button
                      type="button"
                      className="bl-chip"
                      onClick={() =>
                        setSortOrder((s) => (s === "newest" ? "oldest" : "newest"))
                      }
                    >
                      {sortOrder}
                    </button>
                  </div>
                </div>
              </div>

              <div className="win-body bl-list-body" data-lenis-prevent>
                {filteredPosts.length === 0 ? (
                  <div className="bl-empty">
                    <p className="empty-title">no posts match your filter</p>
                    <p className="small">try another keyword or reset the date filter.</p>
                    {(query || periodFilter !== "all" || exactDate) && (
                      <button
                        type="button"
                        className="btn"
                        style={{ marginTop: "1rem", padding: "0.5rem 0.9rem", fontSize: "0.7rem" }}
                        onClick={resetFilters}
                      >
                        <span>reset filters</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="bl-rows">
                    {filteredPosts.map((p, i) => (
                      <button
                        key={p.id}
                        type="button"
                        className="blog-row bl-row"
                        data-cursor="read"
                        onClick={() => openPostFromList(p)}
                      >
                        <span className="blog-index" aria-hidden="true">
                          {String(i + 1).padStart(3, "0")}
                        </span>
                        <span className="blog-date">{p.date}</span>
                        <span className="blog-main">
                          <span className="blog-title">
                            <HighlightMatch text={p.title} query={query} />
                          </span>
                          <span className="blog-excerpt">
                            <HighlightMatch text={p.excerpt} query={query} />
                          </span>
                        </span>
                        <span className="blog-go nf" aria-hidden="true">&#xf061;</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 2. Detailed Single-Blog Modal (direct row click OR picked from blog.list) */}
            <div
              className="win"
              ref={detailWinRef}
              role="dialog"
              aria-modal="true"
              aria-label={activePost ? activePost.title : "blog reader"}
              aria-hidden={!activePost}
            >
              <div className="win-bar px-dots" data-cursor="drag">
                <span className="win-title">
                  <span className="nf" aria-hidden="true">&#xf02d;</span>{" "}
                  <span
                    className="win-title-text"
                    data-title={activePost ? `${activePost.title}.md` : "blog.reader"}
                  >
                    {activePost ? `${activePost.title}.md` : "blog.reader"}
                  </span>
                </span>
                <div className="win-bar-actions">
                  {fromList && (
                    <button
                      className="pop-close"
                      type="button"
                      onClick={() => closeDetail(true)}
                    >
                      <span className="nf" aria-hidden="true">&#xf060;</span>{" "}
                      <span>list</span>
                    </button>
                  )}
                  <button
                    className="pop-close"
                    type="button"
                    onClick={() => closeDetail(false)}
                  >
                    <span className="nf" aria-hidden="true">&#xf00d;</span>{" "}
                    <span>close</span>
                  </button>
                </div>
              </div>
              <div className="win-body" data-lenis-prevent>
                {activePost && (
                  <article className="bl-detail-article">
                    <p className="win-date">{activePost.date}</p>
                    <h3 className="bl-detail-title">{activePost.title}</h3>
                    {activePost.excerpt && (
                      <p className="bl-detail-excerpt">{activePost.excerpt}</p>
                    )}
                    <div className="bl-detail-body">
                      {activePost.body.map((par, i) => (
                        <p key={i}>{par}</p>
                      ))}
                    </div>
                  </article>
                )}
              </div>
            </div>
          </>,
          document.body,
        )}
    </section>
  );
}
