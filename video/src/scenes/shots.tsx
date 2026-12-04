import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, FONT, STAGE, ease } from "../theme";
import { Appear, Glass, Label, countTo } from "../common";

type Shot = { img: string; text: string; t: number; fx?: number; stop?: boolean; yes?: boolean };

// Masked pictures of a real run on our own demo farm, one after another, with the run's own clock.
export const Shots: React.FC<{ chat?: string; shots: Shot[]; dur: number; demoTag: string }> = ({ chat, shots, dur, demoTag }) => {
  const f = useCurrentFrame();
  const per = dur / shots.length;
  const i = Math.min(shots.length - 1, Math.floor(f / per));
  const s = shots[i];
  const local = f - i * per;
  const prev = shots[Math.max(0, i - 1)];
  const clock = interpolate(local, [0, Math.min(8, per)], [prev.t, s.t], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const imgH = 520;
  const scale = imgH / 793;
  const fx = s.fx ?? 0.7;
  const left = -(1911 * scale - STAGE.w) * fx;
  const pop = ease(interpolate(local, [0, 8], [0, 1], { extrapolateRight: "clamp" }));
  return (
    <div style={{ position: "absolute", left: STAGE.x, top: STAGE.y, width: STAGE.w, height: STAGE.h }}>
      <Appear>
        <div style={{ display: "inline-block", fontFamily: FONT.ui, fontWeight: 700, fontSize: 30, letterSpacing: ".06em", textTransform: "uppercase", color: C.warn, border: `2px solid ${C.warn}`, borderRadius: 100, padding: "8px 22px" }}>
          {demoTag}
        </div>
      </Appear>
      {chat && (
        <Appear delay={3} style={{ marginTop: 18 }}>
          <div style={{ background: "rgba(127,168,255,.20)", border: "2px solid rgba(127,168,255,.45)", borderRadius: "28px 28px 8px 28px", padding: "22px 30px", marginLeft: 120, fontFamily: FONT.ui, fontWeight: 500, fontSize: 42, lineHeight: 1.2, color: C.ink }}>
            {chat}
          </div>
        </Appear>
      )}
      <div style={{ position: "relative", marginTop: 22, width: STAGE.w, height: imgH, overflow: "hidden", borderRadius: 24, border: `3px solid ${s.stop ? C.warn : "rgba(238,242,246,.16)"}`, boxShadow: s.stop ? "0 0 60px rgba(242,196,107,.35)" : undefined }}>
        <Img src={staticFile(s.img)} style={{ position: "absolute", left, top: 0, width: 1911 * scale, height: imgH, opacity: 0.35 + 0.65 * pop, filter: s.stop ? "saturate(.7) brightness(.75)" : undefined }} />
        {s.stop && (
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ background: C.warn, color: C.night, fontFamily: FONT.display, fontWeight: 800, fontSize: 110, letterSpacing: "-0.03em", padding: "10px 44px", borderRadius: 24, transform: `scale(${0.8 + 0.2 * pop})` }}>STOP</div>
          </div>
        )}
        {s.yes && (
          <div style={{ position: "absolute", left: 24, top: 24, background: C.green, color: C.night, fontFamily: FONT.display, fontWeight: 800, fontSize: 64, padding: "4px 32px", borderRadius: 100 }}>You said yes</div>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 20, gap: 20 }}>
        <div style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: 40, color: s.stop ? C.warn : C.ink, lineHeight: 1.15, width: 640 }}>{s.text}</div>
        <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 110, color: C.aurora, letterSpacing: "-0.04em", lineHeight: 1 }}>
          {clock.toFixed(0)}<span style={{ fontSize: 50 }}>s</span>
        </div>
      </div>
    </div>
  );
};

// ---- Last frame ----
export const End: React.FC<{ ask: string; note?: string }> = ({ ask, note }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: STAGE.x, top: STAGE.y, width: STAGE.w, height: STAGE.h, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <Appear dy={10}><Img src={staticFile("brand/findland.svg")} alt="FindLand" style={{ width: 640 }} /></Appear>
      <Appear delay={8} style={{ marginTop: 34 }}>
        <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 104, color: C.ink, letterSpacing: "-0.04em" }}>findland.app</div>
      </Appear>
      <Appear delay={16} style={{ marginTop: 30 }}>
        <Label color={C.aurora} size={42}>Ask it in ChatGPT or Claude</Label>
      </Appear>
      <Appear delay={22} style={{ marginTop: 22 }}>
        <Glass style={{ padding: "22px 34px" }}>
          <div style={{ fontFamily: FONT.text, fontStyle: "italic", fontSize: 52, lineHeight: 1.2, color: C.ink }}>{ask}</div>
        </Glass>
      </Appear>
      {note && (
        <Appear delay={30} style={{ marginTop: 26 }}>
          <div style={{ fontFamily: FONT.ui, fontSize: 30, color: C.source }}>{note}</div>
        </Appear>
      )}
    </div>
  );
};
