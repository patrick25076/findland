import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, FONT, STAGE, ease } from "../theme";
import { Appear, Glass, Label, Stage, countTo } from "../common";

// ---- Map: NASA night lights as small squares, dark spots in green, a line to the best one. ----
type Spot = { name?: string; lat: number; lng: number; best?: boolean };
export const MapScene: React.FC<{
  centre: { lat: number; lng: number; label: string };
  rows: string[]; // 40 x 40 digits, 0 dark to 9 bright, 2 km a cell
  spots: Spot[];
  title: string;
  bestLine: string;
  bestSub: string;
}> = ({ centre, rows, spots, title, bestLine, bestSub }) => {
  const f = useCurrentFrame();
  const cell = 22;
  const n = 40;
  const gx = (STAGE.w - n * cell) / 2;
  const kmX = (lng: number) => (lng - centre.lng) * Math.cos((centre.lat * Math.PI) / 180) * 111.32;
  const kmY = (lat: number) => (lat - centre.lat) * 111.2;
  const px = (lng: number) => gx + (n / 2) * cell + (kmX(lng) / 2) * cell;
  const py = (lat: number) => 40 + (n / 2) * cell - (kmY(lat) / 2) * cell;
  const best = spots.find((s) => s.best)!;
  const cx = px(centre.lng), cy = py(centre.lat), bx = px(best.lng), by = py(best.lat);
  const len = Math.hypot(bx - cx, by - cy);
  const draw = ease(interpolate(f, [30, 60], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const reveal = ease(interpolate(f, [0, 24], [0, 1], { extrapolateRight: "clamp" }));
  return (
    <div style={{ position: "absolute", left: STAGE.x, top: STAGE.y - 20, width: STAGE.w, height: STAGE.h + 20 }}>
      <Appear><Label color={C.glacier} style={{ position: "absolute", left: 0, top: 0 }}>{title}</Label></Appear>
      <svg width={STAGE.w} height={STAGE.h + 20} style={{ position: "absolute", left: 0, top: 0 }}>
        {rows.map((row, r) =>
          row.split("").map((d, c) => {
            const v = Number(d);
            if (r < 2 || r > 37) return null;
            const wave = (r + c) / 80;
            const show = reveal > wave * 0.8;
            return (
              <rect key={`${r}-${c}`} x={gx + c * cell + 2} y={40 + r * cell - 2 * cell + 2} width={cell - 4} height={cell - 4}
                fill={v === 0 ? C.line : C.warn} opacity={show ? (v === 0 ? 0.55 : 0.25 + v * 0.08) : 0} />
            );
          }),
        )}
        {/* line from the city to the best spot */}
        <line x1={cx} y1={cy} x2={cx + (bx - cx) * draw} y2={cy + (by - cy) * draw} stroke={C.green} strokeWidth={6} strokeDasharray="4 14" strokeLinecap="round" />
        {spots.filter((s) => !s.best).map((s, i) => (
          <rect key={i} x={px(s.lng) - 12} y={py(s.lat) - 12} width={24} height={24} fill={C.glacier} opacity={reveal} />
        ))}
        <rect x={bx - 17} y={by - 17} width={34} height={34} fill={C.green} opacity={draw > 0.9 ? 1 : 0.15} />
        <rect x={bx - 17 - 8 * (1 + Math.sin(f / 5))} y={by - 17 - 8 * (1 + Math.sin(f / 5))} width={34 + 16 * (1 + Math.sin(f / 5))} height={34 + 16 * (1 + Math.sin(f / 5))} fill="none" stroke={C.green} strokeWidth={3} opacity={draw > 0.9 ? 0.7 : 0} />
        <rect x={cx - 15} y={cy - 15} width={30} height={30} fill={C.ink} />
      </svg>
      <div style={{ position: "absolute", left: cx + 26, top: cy - 20, fontFamily: FONT.ui, fontWeight: 700, fontSize: 34, color: C.ink, background: "rgba(5,7,12,.82)", padding: "2px 12px", borderRadius: 10 }}>{centre.label}</div>
      <Appear delay={50} style={{ position: "absolute", left: 0, top: 590, width: STAGE.w }}>
        <Glass style={{ padding: "22px 30px" }}>
          <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 60, color: C.green, letterSpacing: "-0.03em", lineHeight: 1 }}>{bestLine}</div>
          <div style={{ fontFamily: FONT.ui, fontWeight: 500, fontSize: 38, color: C.ink, marginTop: 8 }}>{bestSub}</div>
        </Glass>
      </Appear>
    </div>
  );
};

// ---- Price line that draws itself. ----
type Pt = { date: string; price: number; label?: string };
export const LineChart: React.FC<{ title: string; points: Pt[]; unit: string; min: number; max: number; foot?: string }> = ({ title, points, unit, min, max, foot }) => {
  const f = useCurrentFrame();
  const w = 840, h = 470, padL = 30, padT = 30;
  const t0 = new Date(points[0].date).getTime();
  const t1 = new Date(points[points.length - 1].date).getTime();
  const X = (d: string) => padL + ((new Date(d).getTime() - t0) / (t1 - t0)) * (w - 60);
  const Y = (p: number) => padT + (1 - (p - min) / (max - min)) * (h - 60);
  const xy = points.map((p) => [X(p.date), Y(p.price)] as const);
  const path = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const prog = ease(interpolate(f, [6, 78], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  // x position of the line's head, so dots and labels appear as it passes
  const head = padL + prog * (w - 60);
  const first = points[0], last = points[points.length - 1];
  return (
    <Stage>
      <Appear><Label color={C.glacier}>{title}</Label></Appear>
      <Appear delay={4} style={{ display: "flex", alignItems: "baseline", gap: 16, marginTop: 6 }}>
        <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 200, color: C.warn, letterSpacing: "-0.05em", lineHeight: 1 }}>
          {Math.round(first.price + (last.price - first.price) * Math.max(0, Math.min(1, (head - padL) / (w - 60)))) }
          <span style={{ fontSize: 110 }}>{unit}</span>
        </div>
      </Appear>
      <svg width={w + 20} height={h + 60} style={{ marginTop: 10, overflow: "visible" }}>
        {[min, (min + max) / 2, max].map((v) => (
          <g key={v}>
            <line x1={padL} x2={w - 30} y1={Y(v)} y2={Y(v)} stroke={C.line} strokeWidth={2} />
            <text x={padL} y={Y(v) - 8} fill={C.source} fontFamily={FONT.ui} fontSize={30}>{Math.round(v)}{unit}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke={C.warn} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - prog} />
        {xy.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={x <= head ? 12 : 0} fill={C.night} stroke={C.warn} strokeWidth={6} />
        ))}
        {points.map((p, i) =>
          p.label && X(p.date) <= head ? (
            <g key={i}>
              <text x={Math.min(Math.max(X(p.date), 80), w - 80)} y={Y(p.price) - 28} textAnchor="middle" fill={C.ink} fontFamily={FONT.display} fontWeight={800} fontSize={46}>{p.label}</text>
            </g>
          ) : null,
        )}
        <text x={padL} y={h + 36} fill={C.source} fontFamily={FONT.ui} fontSize={30}>{first.date.slice(0, 7)}</text>
        <text x={w - 30} y={h + 36} textAnchor="end" fill={C.source} fontFamily={FONT.ui} fontSize={30}>{last.date.slice(0, 7)}</text>
      </svg>
      {foot && (
        <Appear delay={70}>
          <div style={{ fontFamily: FONT.text, fontSize: 46, color: C.ink, marginTop: 4 }}>{foot}</div>
        </Appear>
      )}
    </Stage>
  );
};

// ---- Matrix: rows of tours, chips with a status. ----
type Cell = { label: string; status: "full" | "left" | "free" | "none"; text?: string };
type Row = { name: string; cells: Cell[] };
const statusStyle = (s: Cell["status"]) =>
  s === "full" ? { bg: C.off, fg: C.ink, t: "FULL" } : s === "left" ? { bg: C.warn, fg: C.night, t: "1 LEFT" } : s === "free" ? { bg: C.free, fg: C.night, t: "FREE" } : { bg: "transparent", fg: C.quiet, t: "NOT ON SALE" };
export const Matrix: React.FC<{ title: string; rows: Row[]; foot?: string }> = ({ title, rows, foot }) => {
  const f = useCurrentFrame();
  let k = 0;
  return (
    <Stage>
      <Appear><Label color={C.glacier} style={{ marginBottom: 22 }}>{title}</Label></Appear>
      {rows.map((r, i) => (
        <div key={i} style={{ marginBottom: 26 }}>
          <Appear delay={i * 6}>
            <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 54, color: C.ink, letterSpacing: "-0.03em", marginBottom: 10 }}>{r.name}</div>
          </Appear>
          <div style={{ display: "flex", gap: 16 }}>
            {r.cells.map((c, j) => {
              const st = statusStyle(c.status);
              const d = 10 + k++ * 5;
              const p = ease(interpolate(f, [d, d + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
              const flip = ease(interpolate(f, [d + 8, d + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
              return (
                <div key={j} style={{ width: c.status === "none" ? 420 : 205, height: 122, borderRadius: 20, opacity: p, transform: `scale(${0.9 + 0.1 * p})`,
                  background: flip > 0.5 ? st.bg : "rgba(203,210,206,.14)", border: `3px solid ${c.status === "none" ? C.line : "transparent"}`,
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: flip > 0.5 ? st.fg : C.quiet }}>
                  <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 52, lineHeight: 1 }}>{c.label}</div>
                  <div style={{ fontFamily: FONT.ui, fontWeight: 700, fontSize: 30, letterSpacing: ".06em", marginTop: 6 }}>{c.text ?? st.t}</div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {foot && <Appear delay={40}><div style={{ fontFamily: FONT.text, fontSize: 44, color: C.quiet }}>{foot}</div></Appear>}
    </Stage>
  );
};

// ---- Next free day: big date and days to wait. ----
type Free = { name: string; date?: string; days?: number; none?: string };
export const NextFree: React.FC<{ title: string; rows: Free[]; foot?: string }> = ({ title, rows, foot }) => {
  const f = useCurrentFrame();
  return (
    <Stage>
      <Appear><Label color={C.glacier} style={{ marginBottom: 26 }}>{title}</Label></Appear>
      {rows.map((r, i) => (
        <Appear key={i} delay={6 + i * 10} style={{ marginBottom: 22 }}>
          <Glass style={{ padding: "22px 32px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 46, color: C.ink, letterSpacing: "-0.03em", lineHeight: 1.05, width: 390 }}>{r.name}</div>
            {r.none ? (
              <div style={{ fontFamily: FONT.ui, fontWeight: 700, fontSize: 42, color: C.warn, textAlign: "right" }}>{r.none}</div>
            ) : (
              <div style={{ textAlign: "right" }}>
                <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 70, color: C.free, letterSpacing: "-0.04em", lineHeight: 1 }}>{r.date}</div>
                <div style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: 34, color: C.quiet }}>in {countTo(f, 12 + i * 10, 16, r.days ?? 0)} days</div>
              </div>
            )}
          </Glass>
        </Appear>
      ))}
      {foot && <Appear delay={46}><div style={{ fontFamily: FONT.text, fontSize: 44, color: C.quiet }}>{foot}</div></Appear>}
    </Stage>
  );
};
