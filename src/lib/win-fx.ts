import { gsap } from "gsap";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";

let registered = false;
function ensurePlugins() {
  if (registered) return;
  gsap.registerPlugin(Draggable, InertiaPlugin, ScrambleTextPlugin);
  registered = true;
}

export function getWinBounds(win: HTMLElement) {
  return {
    minX: -win.offsetWidth + 120,
    maxX: window.innerWidth - 120,
    minY: 0,
    maxY: window.innerHeight - 60,
  };
}

/**
 * Attaches GSAP Draggable + InertiaPlugin momentum to a fixed modal window,
 * keeping zIndexBoost disabled so the global custom cursor stays above it,
 * and adding subtle lift/tilt feedback while dragging.
 */
export function createWinDraggable(win: HTMLElement, bar: HTMLElement): Draggable {
  ensurePlugins();
  let lastX = (gsap.getProperty(win, "x") as number) || 0;

  const lean = () => {
    const cx = (gsap.getProperty(win, "x") as number) || 0;
    const vx = cx - lastX;
    lastX = cx;
    gsap.to(win, {
      rotation: gsap.utils.clamp(-3.5, 3.5, vx * 0.25),
      duration: 0.22,
      ease: "power2.out",
      overwrite: "auto",
    });
  };

  const settle = () => {
    win.classList.remove("dragging");
    gsap.to(win, {
      scale: 1,
      rotation: 0,
      duration: 0.55,
      ease: "elastic.out(1, 0.6)",
      overwrite: "auto",
    });
  };

  const [inst] = Draggable.create(win, {
    trigger: bar,
    type: "x,y",
    bounds: getWinBounds(win),
    inertia: true,
    edgeResistance: 0.75,
    zIndexBoost: false,
    dragClickables: false,
    clickableTest: (el) => Boolean(el.closest("button, a, input, [data-clickable='true']")),
    onPress() {
      lastX = (gsap.getProperty(win, "x") as number) || 0;
      win.classList.add("dragging");
      gsap.to(win, {
        scale: 1.015,
        duration: 0.2,
        ease: "power2.out",
        overwrite: "auto",
      });
    },
    onDrag: lean,
    onThrowUpdate: lean,
    onRelease() {
      if (!this.tween || !this.tween.isActive()) settle();
    },
    onDragEnd() {
      if (!this.tween || !this.tween.isActive()) settle();
    },
    onThrowComplete: settle,
  });

  return inst;
}

function spawnScan(win: HTMLElement) {
  win.querySelectorAll(".win-scan").forEach((n) => n.remove());
  const beam = document.createElement("div");
  beam.className = "win-scan";
  win.appendChild(beam);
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
}

/**
 * Opens a modal window with CRT scanline unfold, scan beam, title scramble,
 * and subtle body item stagger.
 */
export function animateWinOpen(
  win: HTMLElement,
  bd: HTMLElement | null,
  dragInst?: Draggable | null,
) {
  ensurePlugins();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  gsap.killTweensOf([win, bd]);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = win.offsetWidth || Math.min(880, vw * 0.94);
  const h = win.offsetHeight || Math.min(vh * 0.72, 520);
  const bounds = getWinBounds(win);
  const minX = Math.max(16, bounds.minX);
  const maxX = Math.max(minX, vw - w - 16);
  const minY = Math.max(16, Math.min(56, vh - h - 16));
  const maxY = Math.max(minY, Math.min(bounds.maxY, vh - h - 16));
  const cx = (vw - w) / 2 + (Math.random() * 44 - 22);
  const cy = (vh - h) / 2 + (Math.random() * 32 - 16);
  const x = gsap.utils.clamp(minX, maxX, cx);
  const y = gsap.utils.clamp(minY, maxY, cy);
  gsap.set(win, { x, y, rotation: 0, scale: 1, skewX: 0 });
  if (dragInst) {
    dragInst.applyBounds(bounds);
    dragInst.update(true);
  }

  if (reduced) {
    gsap.set(win, { autoAlpha: 1, scale: 1, skewX: 0, rotation: 0, clearProps: "clipPath" });
    if (bd) gsap.set(bd, { autoAlpha: 1 });
    return;
  }

  gsap.fromTo(
    win,
    { autoAlpha: 0, scale: 0.9, skewX: 3, clipPath: "inset(46% 0% 46% 0%)" },
    {
      autoAlpha: 1,
      scale: 1,
      skewX: 0,
      clipPath: "inset(-14px -14px -14px -14px)",
      duration: 0.44,
      ease: "power3.out",
      clearProps: "clipPath",
    },
  );
  spawnScan(win);

  const titleEl = win.querySelector<HTMLElement>(".win-title-text");
  const titleTxt = titleEl?.dataset.title || titleEl?.textContent || "";
  if (titleEl && titleTxt) {
    gsap.fromTo(
      titleEl,
      { scrambleText: { text: "", chars: "01x#*_" } },
      {
        scrambleText: { text: titleTxt, chars: "lowerCase", speed: 0.75 },
        duration: 0.45,
        delay: 0.08,
        overwrite: "auto",
      },
    );
  }

  const items = win.querySelectorAll<HTMLElement>(".win-body > *");
  if (items.length) {
    gsap.fromTo(
      items,
      { y: 12, autoAlpha: 0 },
      {
        y: 0,
        autoAlpha: 1,
        duration: 0.36,
        stagger: 0.03,
        delay: 0.1,
        ease: "power2.out",
        clearProps: "transform",
      },
    );
  }

  if (bd) {
    gsap.fromTo(bd, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: "power2.out" });
  }
}

/**
 * Closes a modal window with a reverse CRT slit collapse.
 */
export function animateWinClose(
  win: HTMLElement,
  bd: HTMLElement | null,
  onDone?: () => void,
) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  gsap.killTweensOf([win, bd]);
  win.classList.remove("dragging");

  if (reduced) {
    gsap.set(win, {
      autoAlpha: 0,
      visibility: "hidden",
      scale: 1,
      skewX: 0,
      rotation: 0,
      clearProps: "clipPath",
    });
    if (bd) gsap.set(bd, { autoAlpha: 0, visibility: "hidden" });
    onDone?.();
    return;
  }

  gsap.to(win, {
    clipPath: "inset(48% 0% 48% 0%)",
    scale: 0.94,
    skewX: -3,
    autoAlpha: 0,
    duration: 0.26,
    ease: "power2.in",
    onComplete: () => {
      gsap.set(win, {
        visibility: "hidden",
        scale: 1,
        skewX: 0,
        rotation: 0,
        clearProps: "clipPath",
      });
      onDone?.();
    },
  });

  if (bd) {
    gsap.to(bd, {
      autoAlpha: 0,
      duration: 0.26,
      ease: "power2.in",
      onComplete: () => gsap.set(bd, { visibility: "hidden" }),
    });
  }
}
