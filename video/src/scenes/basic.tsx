import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { C, FONT, STAGE, ease } from "../theme";
import { Appear, Glass, Label, Stage, countTo, useIn } from "../common";

// ---- Big numbers (hooks). 1 to 3 items stacked, each counts up. ----
type BigItem = { label: string; value: number; decimals?: number; prefix?: string; suffix?: string; color?: string; small?: boolean; sub?: string };
export const Big: React.FC<{ kicker?: string; items: BigItem[]; foot?: string }> = ({ kicker, items, foot }) => {
  const f = useCurrentFrame();
  const size = items.length === 1 ? 360 : items.length === 2 ? 250 : 190;
  return (
    <Stage>
      {kicker && (
        <Appear>
          <Label color={C.glacier} style={{ textAlign: "center", marginBottom: 18 }}>{kicker}</Label>
        </Appear>
      )}
      {items.map((it, i) => (
        <Appear key={i} delay={i * 8} style={{ textAlign: "center", marginTop: i ? 10 : 0 }}>
          <Label size={44} color={it.color ?? C.quiet}>{it.label}</Label>
          <div
            style={{
              fontFamily: FONT.display,
              fontWeight: 800,
              fontSize: it.small ? size * 0.6 : size,
              lineHeight: 0.95,
              letterSpacing: "-0.05em",
              color: it.color ?? C.aurora,
              textShadow: "0 0 60px rgba(61,255,162,.18)",
            }}
          >
            {it.prefix}
            {countTo(f, i * 8 + 4, 22, it.value, it.decimals ?? 0)}
            <span style={{ fontSize: "0.55em", letterSpacing: 0 }}>{it.suffix}</span>
          </div>
          {it.sub && <div style={{ fontFamily: FONT.text, fontSize: 44, color: C.quiet, marginTop: 6 }}>{it.sub}</div>}
        </Appear>
      ))}
      {foot && (
        <Appear delay={24}>
          <div style={{ fontFamily: FONT.text, fontSize: 48, color: C.pale ?? C.ink, textAlign: "center", marginTop: 26 }}>{foot}</div>
        </Appear>
      )}
    </Stage>
  );
};

// ---- Night clock: a bar from dusk to dawn with the best hours lit. ----
export const Clock: React.FC<{ from: number; to: number; winFrom: number; winTo: number; title: string; winLabel: string; note: string }> = ({
  from, to, winFrom, winTo, title, winLabel, note,
}) => {
  const f = useCurrentFrame();
  const span = to - from;
  const x = (h: number) => ((h - from) / span) * 860;
  const drawn = ease(interpolate(f, [4, 26], [0, 1], { extrapolateRight: "clamp" }));
  const lit = ease(interpolate(f, [22, 40], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }));
  const ticks = [];
  for (let h = from; h <= to; h += 3) ticks.push(h);
  return (
    <Stage>
      <Appear><Label color={C.glacier}>{title}</Label></Appear>
      <Appear delay={4} style={{ marginTop: 16 }}>
        <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 150, color: C.aurora, letterSpacing: "-0.05em", lineHeight: 1, whiteSpace: "nowrap" }}>{winLabel}</div>
      </Appear>
      <div style={{ position: "relative", height: 150, marginTop: 50, width: 900 }}>
        <div style={{ position: "absolute", left: 20, top: 40, width: 860 * drawn, height: 56, background: "rgba(127,168,255,.18)", border: `2px solid ${C.line}`, borderRadius: 12 }} />
        <div
          style={{
            position: "absolute", left: 20 + x(winFrom), top: 40, width: (x(winTo) - x(winFrom)) * lit, height: 56, borderRadius: 12,
            background: `linear-gradient(90deg, ${C.green}, ${C.glacier})`, boxShadow: "0 0 50px rgba(61,255,162,.45)",
          }}
        />
        {ticks.map((h) => (
          <div key={h} style={{ position: "absolute", left: 20 + x(h) - 40, top: 106, width: 80, textAlign: "center", fontFamily: FONT.ui, fontWeight: 600, fontSize: 32, color: C.quiet, opacity: drawn }}>
            {String(((h % 24) + 24) % 24).padStart(2, "0")}
          </div>
        ))}
      </div>
      <Appear delay={30}>
        <div style={{ fontFamily: FONT.text, fontSize: 50, lineHeight: 1.25, color: C.ink, marginTop: 24 }}>{note}</div>
      </Appear>
    </Stage>
  );
};

// ---- Bars: two or three values that disagree. ----
type BarItem = { label: string; value: number; color?: string };
export const Bars: React.FC<{ title: string; items: BarItem[]; foot?: string; unit?: string }> = ({ title, items, foot, unit = "%" }) => {
  const f = useCurrentFrame();
  return (
    <Stage>
      <Appear><Label color={C.glacier} style={{ marginBottom: 30 }}>{title}</Label></Appear>
      {items.map((it, i) => {
        const p = ease(interpolate(f, [8 + i * 12, 34 + i * 12], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }));
        return (
          <div key={i} style={{ marginBottom: 34 }}>
            <Appear delay={i * 12}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <Label size={44} color={C.ink}>{it.label}</Label>
                <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 150, color: it.color ?? C.aurora, letterSpacing: "-0.05em", lineHeight: 1 }}>
                  {countTo(f, 8 + i * 12, 26, it.value)}
                  <span style={{ fontSize: 80 }}>{unit}</span>
                </div>
              </div>
            </Appear>
            <div style={{ height: 36, borderRadius: 10, background: "rgba(203,210,206,.14)", marginTop: 8 }}>
              <div style={{ height: 36, borderRadius: 10, width: `${it.value * p}%`, background: it.color ?? C.aurora }} />
            </div>
          </div>
        );
      })}
      {foot && (
        <Appear delay={50}>
          <div style={{ fontFamily: FONT.text, fontSize: 48, color: C.quiet, marginTop: 6 }}>{foot}</div>
        </Appear>
      )}
    </Stage>
  );
};

// ---- One plain statement, big. ----
export const Say: React.FC<{ kicker?: string; lines: string[]; small?: string; color?: string }> = ({ kicker, lines, small, color }) => (
  <Stage>
    {kicker && <Appear><Label color={C.glacier} style={{ marginBottom: 24 }}>{kicker}</Label></Appear>}
    {lines.map((l, i) => (
      <Appear key={i} delay={4 + i * 14}>
        <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 118, lineHeight: 1, letterSpacing: "-0.04em", color: i === lines.length - 1 && color ? color : C.ink, marginBottom: 14 }}>{l}</div>
      </Appear>
    ))}
    {small && <Appear delay={4 + lines.length * 14}><div style={{ fontFamily: FONT.text, fontSize: 48, color: C.quiet, marginTop: 20, lineHeight: 1.25 }}>{small}</div></Appear>}
  </Stage>
);

// ---- Tip card ----
export const Tip: React.FC<{ n: number; text: string; pages: number; newest: string; extra?: string }> = ({ n, text, pages, newest, extra }) => {
  const f = useCurrentFrame();
  return (
    <Stage>
      <Appear><Label color={C.glacier} style={{ marginBottom: 20 }}>Example {n} of 3</Label></Appear>
      <Appear delay={3}>
        <Glass style={{ padding: 40 }}>
          <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 70, lineHeight: 1.04, letterSpacing: "-0.03em", color: C.ink }}>{text}</div>
          {extra && <div style={{ fontFamily: FONT.text, fontSize: 40, color: C.quiet, marginTop: 20, lineHeight: 1.25 }}>{extra}</div>}
        </Glass>
      </Appear>
      <Appear delay={14} style={{ marginTop: 34 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 22 }}>
          <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 190, color: C.aurora, letterSpacing: "-0.05em", lineHeight: 0.9 }}>
            {countTo(f, 14, 20, pages)}
          </div>
          <div style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: 44, color: C.ink, lineHeight: 1.1 }}>
            pages say this
            <div style={{ color: C.quiet, fontWeight: 500, fontSize: 34, marginTop: 6 }}>newest: {newest}</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 22, flexWrap: "wrap" }}>
          {Array.from({ length: pages }, (_, i) => (
            <div key={i} style={{ width: 34, height: 34, background: C.green, opacity: ease(interpolate(f, [16 + i * 2, 22 + i * 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })) }} />
          ))}
        </div>
      </Appear>
    </Stage>
  );
};
