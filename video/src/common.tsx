import React from "react";
import { AbsoluteFill, interpolate, random, useCurrentFrame } from "remotion";
import { C, FONT, STAGE, W, H, ease } from "./theme";

export type Word = { w: string; s: number; e: number };

export const useIn = (delay = 0, len = 14) => {
  const f = useCurrentFrame();
  return ease(interpolate(f - delay, [0, len], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
};

export const Appear: React.FC<{ delay?: number; children: React.ReactNode; style?: React.CSSProperties; dy?: number }> = ({
  delay = 0,
  children,
  style,
  dy = 24,
}) => {
  const p = useIn(delay);
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * dy}px)`, ...style }}>{children}</div>;
};

// Night sky, drawn by us: dark base, pixel stars, two soft glows.
export const Background: React.FC = () => {
  const f = useCurrentFrame();
  const stars = React.useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        x: random(`x${i}`) * W,
        y: random(`y${i}`) * H,
        s: 3 + Math.floor(random(`s${i}`) * 3),
        o: 0.25 + random(`o${i}`) * 0.55,
        ph: random(`p${i}`) * 6.28,
      })),
    [],
  );
  const drift = Math.sin(f / 90) * 30;
  return (
    <AbsoluteFill style={{ background: C.night }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(900px 700px at ${20 + drift / 10}% 12%, rgba(61,255,162,.16), transparent 70%), radial-gradient(1000px 800px at 90% 70%, rgba(61,123,255,.14), transparent 70%)`,
        }}
      />
      {stars.map((s, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: s.x,
            top: s.y,
            width: s.s,
            height: s.s,
            background: C.ink,
            opacity: s.o * (0.6 + 0.4 * Math.sin(f / 25 + s.ph)),
          }}
        />
      ))}
    </AbsoluteFill>
  );
};

export const Stage: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div
    style={{
      position: "absolute",
      left: STAGE.x,
      top: STAGE.y,
      width: STAGE.w,
      height: STAGE.h,
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      ...style,
    }}
  >
    {children}
  </div>
);

export const Label: React.FC<{ children: React.ReactNode; color?: string; size?: number; style?: React.CSSProperties }> = ({
  children,
  color = C.quiet,
  size = 38,
  style,
}) => (
  <div
    style={{
      fontFamily: FONT.ui,
      fontWeight: 600,
      fontSize: size,
      letterSpacing: ".06em",
      textTransform: "uppercase",
      color,
      lineHeight: 1.15,
      ...style,
    }}
  >
    {children}
  </div>
);

export const Glass: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div
    style={{
      background: "linear-gradient(160deg, rgba(22,34,60,.78), rgba(8,12,26,.72))",
      border: "2px solid rgba(238,242,246,.16)",
      borderRadius: 28,
      boxShadow: "0 24px 60px -28px rgba(0,0,0,.8)",
      ...style,
    }}
  >
    {children}
  </div>
);

export const countTo = (frame: number, delay: number, len: number, to: number, decimals = 0) => {
  const p = ease(interpolate(frame - delay, [0, len], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const v = to * p;
  return decimals ? v.toFixed(decimals) : String(Math.round(v));
};
