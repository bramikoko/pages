// Serves simple-icons SVGs on demand for slugs that are not embedded in
// src/lib/icon-svgs.ts yet — the "automatic" path: add a skill with a
// new icon slug in the cms and it renders immediately, no restart,
// no manual fetch. The server fetches the icon once (batched JSON api,
// server-side, so the browser never touches iconify and its rate
// limit), caches it in memory for the process lifetime, and answers
// with long-lived cache headers so the browser never asks twice.
//
// predev/prebuild still embed slugs into the bundle for the zero-request
// path; this route only catches the gap between "added in cms" and
// "next dev/build".

import { resolveIconSlug } from "@/src/lib/icon-aliases";

// per-process memory cache: slug → svg markup
const cache = new Map<string, string>();

function svgResponse(svg: string) {
  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      // immutable: a slug's glyph never changes, so the browser can
      // cache it for as long as it keeps the page
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug: raw } = await params;
  // the url is /api/icon/<slug>.svg — the extension is cosmetic, strip
  // it before lookup (the api has no icon named "svelte.svg")
  const slug = resolveIconSlug(
    decodeURIComponent(raw).trim().toLowerCase().replace(/\.svg$/, ""),
  );
  // simple-icons slugs are [a-z0-9-] with dots for branded domains —
  // anything else never matches an icon, so refuse it early
  if (!/^[a-z0-9.-]{1,64}$/.test(slug)) {
    return new Response("bad slug", { status: 400 });
  }

  const hit = cache.get(slug);
  if (hit) return svgResponse(hit);

  try {
    const r = await fetch(
      `https://api.iconify.design/simple-icons.json?icons=${encodeURIComponent(slug)}`,
      { headers: { "user-agent": "bram-portfolio/1.0" } },
    );
    if (!r.ok) {
      return new Response("icon api unavailable", { status: 502 });
    }
    const data = await r.json();    const icon = data.icons && data.icons[slug];
    if (!icon || !icon.body) {
      return new Response("unknown icon", { status: 404 });
    }
    const w = icon.width || data.width || 24;
    const h = icon.height || data.height || 24;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${icon.body}</svg>`;
    cache.set(slug, svg);
    return svgResponse(svg);
  } catch {
    return new Response("icon fetch failed", { status: 502 });
  }
}
