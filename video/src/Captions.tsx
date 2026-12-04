import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONT, CAPTION_Y, STAGE } from "./theme";
import type { Word } from "./common";

type Chunk = { words: Word[]; start: number; end: number };

// Group words into short phrases: at most 4 words and 24 characters, break after punctuation.
export const makeChunks = (words: Word[]): Chunk[] => {
  const chunks: Chunk[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) chunks.push({ words: cur, start: cur[0].s, end: cur[cur.length - 1].e });
    cur = [];
  };
  for (const w of words) {
    const len = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    if (cur.length >= 4 || len > 24) flush();
    cur.push(w);
    if (/[.,!?;:]$/.test(w.w) && cur.length >= 2) flush();
  }
  flush();
  return chunks;
};

export const Captions: React.FC<{ words: Word[] }> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const chunks = React.useMemo(() => makeChunks(words), [words]);
  let idx = -1;
  for (let i = 0; i < chunks.length; i++) if (t >= chunks[i].start - 0.05) idx = i;
  if (idx < 0) return null;
  const ch = chunks[idx];
  const next = chunks[idx + 1];
  const hideAt = next ? next.start - 0.05 : ch.end + 0.35;
  if (t > hideAt + 0.02) return null;
  const pop = Math.min(1, (t - ch.start + 0.05) / 0.12);
  return (
    <div
      style={{
        position: "absolute",
        left: STAGE.x,
        top: CAPTION_Y,
        width: STAGE.w,
        height: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        transform: `scale(${0.94 + 0.06 * Math.max(0, pop)})`,
        opacity: Math.max(0, Math.min(1, pop * 1.5)),
      }}
    >
      <div
        style={{
          fontFamily: FONT.display,
          fontWeight: 800,
          fontSize: 100,
          lineHeight: 1.02,
          letterSpacing: "-0.03em",
          color: C.ink,
          textShadow: "0 4px 0 rgba(5,7,12,.9), 0 0 32px rgba(5,7,12,.95), 0 0 6px rgba(5,7,12,1)",
        }}
      >
        {ch.words.map((w, i) => {
          const active = t >= w.s - 0.02 && t <= w.e + 0.04;
          const spoken = t > w.e + 0.04;
          return (
            <span key={i} style={{ color: active ? C.green : spoken ? C.ink : "rgba(243,244,241,.55)", marginRight: 22, display: "inline-block" }}>
              {w.w}
            </span>
          );
        })}
      </div>
    </div>
  );
};
