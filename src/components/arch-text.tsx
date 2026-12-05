import { Fragment } from "react";

export type ArchSegment = {
  text: string;
  className?: string;
};

/**
 * Splits headings or copy into word/character spans marked with [data-arch-item]
 * so the scroll engine can curve the horizontal center upward on scroll-down
 * and downward on scroll-up while keeping outer ends anchored.
 */
export function ArchText({
  segments,
  mode = "chars",
}: {
  segments: ArchSegment[];
  mode?: "chars" | "words";
}) {
  let key = 0;

  return (
    <span aria-hidden="true">
      {segments.map((seg) =>
        seg.text.split(/(\s+)/).map((part) => {
          const k = key++;
          if (!part) return null;
          if (/^\s+$/.test(part)) {
            return <Fragment key={k}> </Fragment>;
          }
          const baseCls = mode === "chars" ? "arch-word nowrap" : "arch-word";
          const wordCls = seg.className ? `${baseCls} ${seg.className}` : baseCls;
          if (mode === "words") {
            return (
              <span key={k} className={wordCls} data-arch-item>
                {part}
              </span>
            );
          }
          return (
            <span key={k} className={wordCls}>
              {Array.from(part).map((ch, ci) => (
                <span key={ci} className="arch-char" data-arch-item>
                  {ch}
                </span>
              ))}
            </span>
          );
        }),
      )}
    </span>
  );
}

/**
 * Section label whose center text can arch between its two anchored horizontal rules.
 */
export function SecLabel({ index, label }: { index: string; label: string }) {
  return (
    <p className="sec-label" data-depth="-18">
      <span className="sec-label-mid" data-arch-mid>
        <span className="sec-index">{index}</span>
        <span>{label}</span>
      </span>
    </p>
  );
}
