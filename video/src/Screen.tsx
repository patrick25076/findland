import React from "react";
import { Img, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "./common";
import { C, FONT, ease } from "./theme";
import { loadFonts } from "./fonts";

// Real screen recording of the booking run on GetYourGuide, 4 December 2026 (out/screen-real.mp4, 48 s).
// Only clean, fully drawn frames of the real recording are used, one held shot per step (public/real/shotN.png,
// cut by scripts/stills-real.sh). The page is never changed. Zoom, cursor, labels and progress bar are ours.
const FPS = 30;
const PAGE_W = 1920;
const PAGE_H = 852;
const QUESTION = "Book the husky sleigh ride for 13 February, two adults";
const RUN_SECONDS = 48;
const XFADE = 0.3;

type Pt = { t: number; x: number; y: number; click?: boolean };
type Cam = { t: number; x: number; y: number; z: number };
type Lab = { from: number; to: number; text: string };
type Shot = { img: string; d: number; real: [number, number]; cam: Cam[]; cursor: Pt[]; labels: Lab[] };

const SHOTS: Shot[] = [
  {
    img: "real/shot1.png", d: 2.6, real: [0, 7],
    cam: [{ t: 0, x: 960, y: 426, z: 1 }, { t: 0.5, x: 720, y: 294, z: 1.5 }, { t: 2.0, x: 720, y: 294, z: 1.5 }, { t: 2.6, x: 960, y: 426, z: 1 }],
    cursor: [{ t: 0, x: 1150, y: 640 }, { t: 1.2, x: 720, y: 294, click: true }],
    labels: [{ from: 0.3, to: 2.5, text: "Opens GetYourGuide" }],
  },
  {
    img: "real/shot2.png", d: 2.8, real: [7, 15],
    cam: [{ t: 0, x: 960, y: 426, z: 1 }, { t: 0.5, x: 900, y: 520, z: 1.4 }, { t: 2.2, x: 900, y: 520, z: 1.4 }, { t: 2.8, x: 960, y: 426, z: 1 }],
    cursor: [{ t: 0, x: 720, y: 294 }, { t: 1.3, x: 880, y: 708, click: true }],
    labels: [{ from: 0.3, to: 2.7, text: "Finds the husky sleigh ride" }],
  },
  {
    img: "real/shot3.png", d: 3.4, real: [15, 26],
    cam: [{ t: 0, x: 960, y: 426, z: 1 }, { t: 0.5, x: 1390, y: 400, z: 1.6 }, { t: 2.8, x: 1390, y: 400, z: 1.6 }, { t: 3.4, x: 960, y: 426, z: 1 }],
    cursor: [{ t: 0, x: 1000, y: 560 }, { t: 1.0, x: 1390, y: 398, click: true }, { t: 1.7, x: 1390, y: 346, click: true }, { t: 2.4, x: 1390, y: 512, click: true }],
    labels: [{ from: 0.3, to: 3.3, text: "13 February, 2 adults" }],
  },
  {
    img: "real/shot4.png", d: 2.4, real: [26, 29],
    cam: [{ t: 0, x: 960, y: 426, z: 1 }, { t: 0.5, x: 1119, y: 520, z: 1.5 }, { t: 1.8, x: 1119, y: 520, z: 1.5 }, { t: 2.4, x: 960, y: 426, z: 1 }],
    cursor: [{ t: 0, x: 1390, y: 300 }, { t: 1.0, x: 1085, y: 555, click: true }],
    labels: [{ from: 0.3, to: 2.3, text: "Continue" }],
  },
  {
    img: "real/shot5.png", d: 2.4, real: [29, 35],
    cam: [{ t: 0, x: 960, y: 426, z: 1 }, { t: 0.5, x: 520, y: 400, z: 1.5 }, { t: 1.8, x: 520, y: 400, z: 1.5 }, { t: 2.4, x: 960, y: 426, z: 1 }],
    cursor: [{ t: 0, x: 1120, y: 555 }, { t: 1.0, x: 500, y: 426, click: true }],
    labels: [{ from: 0.3, to: 2.3, text: "Checkout" }],
  },
  {
    img: "real/shot6.png", d: 3.0, real: [35, 43],
    cam: [{ t: 0, x: 960, y: 426, z: 1 }, { t: 0.5, x: 640, y: 520, z: 1.5 }, { t: 2.4, x: 640, y: 520, z: 1.5 }, { t: 3.0, x: 960, y: 426, z: 1 }],
    cursor: [{ t: 0, x: 500, y: 426 }, { t: 1.0, x: 375, y: 522, click: true }],
    labels: [{ from: 0.3, to: 2.9, text: "Pay later: nothing charged today" }],
  },
  {
    img: "real/shot7.png", d: 6.7, real: [43, 48],
    cam: [
      { t: 0, x: 960, y: 426, z: 1 }, { t: 0.6, x: 640, y: 380, z: 1.6 }, { t: 2.0, x: 640, y: 380, z: 1.6 },
      { t: 2.6, x: 640, y: 560, z: 1.6 }, { t: 4.0, x: 640, y: 560, z: 1.6 },
      { t: 4.6, x: 634, y: 600, z: 1.75 }, { t: 6.7, x: 634, y: 600, z: 1.75 },
    ],
    cursor: [{ t: 0, x: 640, y: 120 }, { t: 0.9, x: 650, y: 313 }, { t: 1.5, x: 485, y: 425 }, { t: 1.9, x: 780, y: 425 }, { t: 3.0, x: 470, y: 553 }, { t: 3.7, x: 470, y: 636 }],
    labels: [
      { from: 0.3, to: 2.1, text: "Card typed, hidden on screen" },
      { from: 2.4, to: 4.3, text: "Stops. Waits for your yes" },
      { from: 4.5, to: 6.7, text: "Nothing is sent until you say yes" },
    ],
  },
];

const INTRO = 2.2;
const starts: number[] = [];
{
  let a = INTRO - XFADE;
  for (const s of SHOTS) {
    starts.push(a);
    a += s.d;
  }
}
const END_AT = starts[SHOTS.length - 1] + SHOTS[SHOTS.length - 1].d - XFADE;
const END_D = 2.8;
export const SCREEN_FRAMES = Math.round((END_AT + END_D) * FPS);

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function camAt(cam: Cam[], t: number) {
  if (t <= cam[0].t) return cam[0];
  for (let i = 0; i < cam.length - 1; i++) {
    const a = cam[i], b = cam[i + 1];
    if (t <= b.t) {
      const k = b.t === a.t ? 1 : ease(clamp01((t - a.t) / (b.t - a.t)));
      return { t, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) };
    }
  }
  return cam[cam.length - 1];
}

function cursorAt(pts: Pt[], t: number) {
  if (t <= pts[0].t) return { x: pts[0].x, y: pts[0].y };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (t <= b.t) {
      const k = ease(clamp01((t - a.t) / (b.t - a.t)));
      return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
    }
  }
  const l = pts[pts.length - 1];
  return { x: l.x, y: l.y };
}

type Layout = { vertical: boolean; W: number; H: number; win: { x: number; y: number; w: number; h: number }; bar: number; label: { y: number; size: number }; prog: { y: number }; truth: { y: number; size: number; w: number } };

const layoutFor = (vertical: boolean): Layout =>
  vertical
    ? { vertical, W: 1080, H: 1920, win: { x: 60, y: 170, w: 960, h: 1000 }, bar: 44, label: { y: 1235, size: 70 }, prog: { y: 1500 }, truth: { y: 1620, size: 32, w: 960 } }
    : { vertical, W: 1920, H: 1080, win: { x: 140, y: 56, w: 1640, h: 772 }, bar: 44, label: { y: 856, size: 58 }, prog: { y: 962 }, truth: { y: 1020, size: 26, w: 1640 } };

const Cursor: React.FC<{ size: number; press: number }> = ({ size, press }) => (
  <svg width={size} height={size * 1.4} viewBox="0 0 24 34" style={{ overflow: "visible", transform: `scale(${1 - 0.12 * press})`, transformOrigin: "2px 2px", filter: "drop-shadow(0 6px 10px rgba(0,0,0,.45))" }}>
    <path d="M2 2 L2 27 L8.5 21 L13 31 L17.5 29 L13 19.5 L22 19.5 Z" fill="#f3f4f1" stroke="#05070c" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

const ShotLayer: React.FC<{ shot: Shot; L: Layout; index: number }> = ({ shot, L, index }) => {
  const f = useCurrentFrame();
  const t = f / FPS;
  const { win, bar } = L;
  const cw = win.w;
  const ch = win.h - bar;
  const b = Math.max(cw / PAGE_W, ch / PAGE_H);
  const cam = camAt(shot.cam, t);
  const m = b * cam.z;
  const ox = Math.min(0, Math.max(cw - PAGE_W * m, cw / 2 - cam.x * m));
  const oy = Math.min(0, Math.max(ch - PAGE_H * m, ch / 2 - cam.y * m));
  const cur = cursorAt(shot.cursor, t);
  const inK = ease(clamp01(t / XFADE));
  // press and ring on each click
  let press = 0;
  const rings: { r: number; o: number }[] = [];
  for (const p of shot.cursor) {
    if (!p.click) continue;
    const dt = t - p.t;
    if (dt > -0.08 && dt < 0.18) press = Math.max(press, 1 - Math.abs(dt - 0.05) / 0.13);
    if (dt >= 0 && dt < 0.75) rings.push({ r: 18 + 80 * ease(dt / 0.75), o: 1 - dt / 0.75 });
  }
  const curSize = 56;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: L.W, height: L.H, opacity: inK, }}>
      <div style={{ position: "absolute", left: win.x, top: win.y + bar, width: cw, height: ch, overflow: "hidden", borderRadius: "0 0 18px 18px" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: PAGE_W, height: PAGE_H, transform: `translate(${ox}px,${oy}px) scale(${m})`, transformOrigin: "0 0" }}>
          <Img src={staticFile(shot.img)} style={{ width: PAGE_W, height: PAGE_H, display: "block" }} />
          {rings.map((r, i) => (
            <div key={i} style={{ position: "absolute", left: cur.x - r.r, top: cur.y - r.r, width: r.r * 2, height: r.r * 2, borderRadius: "50%", border: `${5}px solid ${C.green}`, opacity: r.o, boxShadow: `0 0 18px ${C.green}88` }} />
          ))}
          <div style={{ position: "absolute", left: cur.x - 3, top: cur.y - 3, transform: `scale(${1 / m})`, transformOrigin: "3px 3px" }}>
            <Cursor size={curSize} press={press} />
          </div>
        </div>
      </div>
      {/* labels, below the window so they never cover the page */}
      {shot.labels.map((lb, i) => {
        const a = ease(clamp01((t - lb.from) / 0.35)) * (1 - ease(clamp01((t - (lb.to - 0.25)) / 0.25)));
        if (a <= 0) return null;
        return (
          <div key={i} style={{ position: "absolute", left: win.x, top: L.label.y + (1 - a) * 22, width: win.w, opacity: a, display: "flex", alignItems: "center", gap: 26 }}>
            <div style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: L.label.size * 0.5, color: C.night, background: C.green, borderRadius: 999, padding: "4px 20px", minWidth: 56, textAlign: "center" }}>{index + 1}</div>
            <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: L.label.size, color: C.ink, letterSpacing: "-0.03em", lineHeight: 1.05 }}>{lb.text}</div>
          </div>
        );
      })}
    </div>
  );
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export const Screen: React.FC<{ vertical?: boolean }> = ({ vertical = false }) => {
  loadFonts();
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const L = layoutFor(vertical);
  const t = f / FPS;

  // real seconds of the run
  let real = 0;
  SHOTS.forEach((s, i) => {
    const a = starts[i];
    if (t >= a) real = lerp(s.real[0], s.real[1], clamp01((t - a) / s.d));
  });
  if (t < INTRO - XFADE) real = 0;
  const onScreen = t >= INTRO - XFADE && t < END_AT + 0.3;
  const intro = 1 - ease(clamp01((t - (INTRO - XFADE)) / XFADE));
  const typed = Math.min(QUESTION.length, Math.floor(Math.max(0, t - 0.25) * 34));
  const endA = ease(clamp01((t - END_AT) / 0.5));
  const { win } = L;
  const barX = win.x;
  const barW = win.w;

  return (
    <div style={{ width, height, position: "relative", overflow: "hidden", background: C.night, fontFamily: FONT.ui }}>
      <Background />

      {/* browser window frame */}
      <div style={{ position: "absolute", left: win.x, top: win.y, width: win.w, height: win.h, borderRadius: 18, background: "#e8ebef", boxShadow: "0 30px 80px rgba(0,0,0,.55), 0 0 0 2px rgba(203,210,206,.25)", opacity: t < INTRO - XFADE ? 0 : 1 }}>
        <div style={{ height: L.bar, display: "flex", alignItems: "center", gap: 10, padding: "0 18px", background: "#1b222b", borderRadius: "18px 18px 0 0" }}>
          {["#f2c46b", "#7ff0c3", "#7fa8ff"].map((c) => (
            <div key={c} style={{ width: 14, height: 14, borderRadius: "50%", background: c, opacity: 0.85 }} />
          ))}
          <div style={{ marginLeft: 18, flex: 1, height: 26, borderRadius: 13, background: "#0c1116", color: C.quiet, fontSize: 18, lineHeight: "26px", paddingLeft: 16, fontFamily: FONT.ui }}>getyourguide.com</div>
        </div>
      </div>

      {SHOTS.map((s, i) => (
        <Sequence key={i} from={Math.round(starts[i] * FPS)} durationInFrames={Math.round((s.d + 0.1) * FPS) + (i === SHOTS.length - 1 ? Math.round(XFADE * FPS) : Math.round(XFADE * FPS))} layout="none">
          <ShotLayer shot={s} L={L} index={i} />
        </Sequence>
      ))}

      {/* progress bar with the real seconds of the run */}
      {onScreen && (
        <div style={{ position: "absolute", left: barX, top: L.prog.y, width: barW, opacity: 1 - endA }}>
          <div style={{ position: "relative", height: 8, borderRadius: 4, background: "rgba(203,210,206,.22)" }}>
            <div style={{ position: "absolute", left: 0, top: 0, height: 8, borderRadius: 4, background: C.green, width: `${(real / RUN_SECONDS) * 100}%` }} />
            {SHOTS.map((s, i) => (
              <div key={i} style={{ position: "absolute", left: `${(s.real[0] / RUN_SECONDS) * 100}%`, top: -4, width: 3, height: 16, background: C.ink, opacity: 0.6 }} />
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontFamily: FONT.ui, fontWeight: 500, fontSize: vertical ? 28 : 24, color: C.quiet }}>
            <span>Real time of the run</span>
            <span style={{ color: C.ink }}>{clock(real)} of {clock(RUN_SECONDS)}</span>
          </div>
        </div>
      )}

      {/* the truth line, the whole time */}
      <div style={{ position: "absolute", left: win.x, top: L.truth.y, width: L.truth.w, fontFamily: FONT.ui, fontWeight: 400, fontSize: L.truth.size, color: C.quiet, lineHeight: 1.3, zIndex: 5 }}>
        Real screen recording, 4 December 2026, GetYourGuide. Edited for clarity: loading frames cut, zoom, cursor and labels added.
      </div>

      {/* opening: the request as typed in an AI chat */}
      {intro > 0 && (
        <div style={{ position: "absolute", inset: 0, opacity: intro, background: C.night, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <Background />
          <div style={{ position: "relative", width: vertical ? 900 : 1500 }}>
            <div style={{ fontFamily: FONT.ui, fontWeight: 500, fontSize: vertical ? 34 : 30, color: C.quiet, marginBottom: 22 }}>You, in an AI chat (ChatGPT or Claude)</div>
            <div style={{ background: "rgba(127,168,255,.22)", border: "2px solid rgba(127,168,255,.5)", borderRadius: "36px 36px 10px 36px", padding: vertical ? "34px 40px" : "36px 50px", fontFamily: FONT.ui, fontWeight: 500, fontSize: vertical ? 64 : 66, lineHeight: 1.15, color: C.ink, minHeight: vertical ? 300 : 160 }}>
              {QUESTION.slice(0, typed)}
              {typed < QUESTION.length && <span style={{ color: C.green }}>|</span>}
            </div>
          </div>
        </div>
      )}

      {/* last frame */}
      {endA > 0 && (
        <div style={{ position: "absolute", inset: 0, opacity: endA, background: C.night, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
          <Background />
          <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}>
            <Img src={staticFile("brand/findland.svg")} alt="FindLand" style={{ width: vertical ? 640 : 560 }} />
            <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: vertical ? 100 : 96, color: C.ink, letterSpacing: "-0.04em", marginTop: 30 }}>findland.app</div>
          </div>
        </div>
      )}
    </div>
  );
};
