import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "./common";
import { C, FONT, ease } from "./theme";
import { loadFonts } from "./fonts";

// The real run: husky sleigh ride on GetYourGuide, Sat 13 Feb 2027, 2 adults, recorded 4 Dec 2026, 15:39 Finnish time.
// Seconds are the run's own. Pictures are the masked ones the booking agent keeps (private/gyg/last -> public/gyg).
const STEPS: { t: number; text: string; img?: string }[] = [
  { t: 6.3, text: "Opened the page" },
  { t: 12.3, text: "Set 2 people", img: "gyg/step-1.jpg" },
  { t: 14.8, text: "Went to checkout" },
  { t: 19.5, text: "Opened the payment page", img: "gyg/step-3.jpg" },
  { t: 24.3, text: "Chose Pay later", img: "gyg/step-4.jpg" },
  { t: 27.8, text: "Typed the saved card", img: "gyg/step-5.jpg" },
  { t: 28.8, text: "Stopped for your yes", img: "gyg/step-6.jpg" },
];
const REAL = 28.8;
const QUESTION = "Book the husky sleigh ride for 13 February, two adults";
const FPS = 30;
const T = { chat: 3, run: 12, yes: 12.6, done: 14.6, end: 20 };
const RES_END = 17.5;

const Bubble: React.FC<{ text: string; size: number; typed?: number }> = ({ text, size, typed }) => (
  <div style={{ background: "rgba(127,168,255,.22)", border: "2px solid rgba(127,168,255,.5)", borderRadius: "30px 30px 8px 30px", padding: "18px 30px", fontFamily: FONT.ui, fontWeight: 500, fontSize: size, lineHeight: 1.2, color: C.ink }}>
    {typed === undefined ? text : text.slice(0, typed)}
    {typed !== undefined && typed < text.length && <span style={{ color: C.green }}>|</span>}
  </div>
);

export const Demo: React.FC<{ vertical?: boolean }> = ({ vertical }) => {
  loadFonts();
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const t = f / FPS;
  const s = vertical ? 1 : 1.0;
  const pad = vertical ? 60 : 70;
  const fs = (n: number) => n * (vertical ? 1 : 0.95);

  // run clock: real seconds, 0 at T.chat, REAL at T.run
  const real = Math.max(0, Math.min(REAL, ((t - T.chat) / (T.run - T.chat)) * REAL));
  const stepsDone = STEPS.filter((st) => st.t <= real + 0.001);
  const pic = [...STEPS].reverse().find((st) => st.img && st.t <= real)?.img;
  const inRun = t >= T.chat && t < T.done;
  const stopped = t >= T.run && t < T.done;
  const yes = t >= T.yes;
  const fade = (a: number, b: number) => ease(interpolate(t, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));

  const typedN = Math.min(QUESTION.length, Math.floor(Math.max(0, t - 0.3) * 20));

  // geometry
  const picBox = vertical ? { x: pad, y: 300, w: W - 2 * pad, h: 520 } : { x: pad, y: 220, w: 1080, h: 600 };
  const stepBox = vertical ? { x: pad, y: 850, w: W - 2 * pad } : { x: 1230, y: 220, w: 620 };
  const picScale = picBox.h / 849; // pictures are 1911 x 849 -> show the whole width cropped to the box width
  const imgW = 1911 * picScale;

  return (
    <div style={{ width: W, height: H, position: "relative", overflow: "hidden", fontFamily: FONT.ui }}>
      <Background />
      {/* chat header: the question, large while typed, then small on top */}
      <div style={{ position: "absolute", left: pad, top: t < T.chat ? (vertical ? 560 : 330) : vertical ? 210 : 70, width: W - 2 * pad - (vertical ? 120 : 0), transition: "none", opacity: Math.min(1, fade(0, 0.3) * 1), transform: `translateY(${t < T.chat ? 0 : 0}px)` }}>
        <div style={{ marginLeft: vertical ? 0 : 200 }}>
          <Bubble text={t >= T.yes ? "Yes, book it" : QUESTION} size={t < T.chat ? (vertical ? 64 : 72) : vertical ? 38 : 38} typed={t < T.chat ? typedN : undefined} />
        </div>
      </div>

      {/* picture and steps */}
      {inRun && t >= T.chat && (
        <>
          <div style={{ position: "absolute", left: picBox.x, top: picBox.y, width: picBox.w, height: picBox.h, overflow: "hidden", borderRadius: 24, border: `3px solid ${stopped ? C.warn : "rgba(238,242,246,.18)"}`, background: "#0a0f17", opacity: fade(T.chat, T.chat + 0.4), boxShadow: stopped ? "0 0 60px rgba(242,196,107,.35)" : undefined }}>
            {pic ? (
              <Img src={staticFile(pic)} style={{ position: "absolute", left: pic === "gyg/step-1.jpg" ? -(imgW - picBox.w) * 0.55 : -(imgW - picBox.w) / 2, top: 0, width: imgW, height: picBox.h }} />
            ) : (
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT.display, fontWeight: 800, fontSize: fs(52), color: C.quiet }}>Opening GetYourGuide…</div>
            )}
            {stopped && (
              <div style={{ position: "absolute", left: 0, right: 0, bottom: 28, display: "flex", justifyContent: "center" }}>
                <div style={{ background: C.warn, color: C.night, fontFamily: FONT.display, fontWeight: 800, fontSize: fs(70), padding: "6px 36px", borderRadius: 20 }}>STOP. Waiting for your yes</div>
              </div>
            )}
          </div>
          <div style={{ position: "absolute", left: stepBox.x, top: stepBox.y, width: stepBox.w, opacity: fade(T.chat, T.chat + 0.4) }}>
            {STEPS.map((st, i) => {
              const done = st.t <= real + 0.001;
              const last = i === STEPS.length - 1;
              return (
                <div key={i} style={{ display: "flex", alignItems: "baseline", gap: 18, marginBottom: vertical ? 10 : 18, opacity: done ? 1 : 0.18 }}>
                  <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: fs(vertical ? 44 : 52), color: last ? C.warn : C.aurora, width: vertical ? 140 : 150, flex: "none", letterSpacing: "-0.03em" }}>{st.t.toFixed(1)} s</div>
                  <div style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: fs(vertical ? 36 : 40), color: last ? C.warn : C.ink, lineHeight: 1.1 }}>{st.text}</div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* reserved: our own card, from the separate booked run */}
      {t >= T.done && t < RES_END && (
        <div style={{ position: "absolute", left: pad, top: vertical ? 420 : 230, width: W - 2 * pad - (vertical ? 120 : 0), opacity: fade(T.done, T.done + 0.3) }}>
          <div style={{ border: "2px solid rgba(238,242,246,.16)", borderRadius: 28, padding: "36px 44px", background: "linear-gradient(160deg, rgba(22,34,60,.78), rgba(8,12,26,.72))" }}>
            <div style={{ fontFamily: FONT.ui, fontWeight: 700, fontSize: 34, letterSpacing: ".06em", textTransform: "uppercase", color: C.quiet }}>Booking</div>
            <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: vertical ? 190 : 200, color: C.green, letterSpacing: "-0.05em", lineHeight: 1 }}>Reserved</div>
            <div style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: vertical ? 46 : 50, color: C.ink, marginTop: 14, lineHeight: 1.15 }}>Pay later. Nothing is charged today.</div>
            <div style={{ fontFamily: FONT.ui, fontWeight: 500, fontSize: 32, color: C.warn, marginTop: 18 }}>From a separate booked run, Arktikum ticket, 4 Dec 2026, 15:23. Drawn by us from its report.</div>
          </div>
        </div>
      )}

      {/* the truthful label */}
      {t >= T.chat && t < RES_END && (
        <div style={{ position: "absolute", left: pad, bottom: vertical ? 440 : 60, width: W - 2 * pad - (vertical ? 120 : 0), fontFamily: FONT.ui, fontWeight: 600, fontSize: vertical ? 32 : 30, color: "#aab3bb", lineHeight: 1.25, textShadow: "0 0 10px #05070c" }}>
          Recorded 4 December 2026, 15:39. Real run, sped up: {REAL.toFixed(1)} seconds real, {(T.run - T.chat)} here. GetYourGuide, husky sleigh ride, Sat 13 Feb 2027, 2 adults. Card fields hidden.
          {inRun && <span style={{ color: C.aurora }}>  Run clock: {real.toFixed(1)} s</span>}
        </div>
      )}

      {/* last frame */}
      {t >= RES_END && (
        <div style={{ position: "absolute", inset: 0, background: C.night, opacity: fade(RES_END, RES_END + 0.3), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
          <Background />
          <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}>
            <Img src={staticFile("brand/findland.svg")} alt="FindLand" style={{ width: vertical ? 640 : 560 }} />
            <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: vertical ? 100 : 96, color: C.ink, letterSpacing: "-0.04em", marginTop: 30 }}>findland.app</div>
            <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: vertical ? 64 : 62, color: C.green, letterSpacing: "-0.03em", marginTop: 22, lineHeight: 1.05, maxWidth: W - 200 }}>A cloud browser on boat,<br />a real site, today.</div>
          </div>
        </div>
      )}
    </div>
  );
};
