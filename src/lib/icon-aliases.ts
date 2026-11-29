// Hand-written alias map for simple-icons slugs that were renamed or
// are commonly mistyped in the cms. The cms stores the friendly name
// ("vscode"); the real slug is "visualstudiocode". Every icon path —
// the embedded lookup in skills.tsx, the /api/icon route, and the
// fetch-icons script — resolves through this map, so a renamed slug
// just works instead of silently rendering nothing.
export const ICON_ALIASES: Record<string, string> = {
  vscode: "visualstudiocode",
  golang: "go",
  nodejs: "nodedotjs",
  vuejs: "vue",
  angularjs: "angular",
  postgresql: "postgresql", // identity entries document checked names
  javascript: "javascript",
};

export function resolveIconSlug(slug: string): string {
  return ICON_ALIASES[slug] || slug;
}
