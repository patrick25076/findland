import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, FONT, STAGE, ease } from "../theme";
import { Appear, Glass, Label, Stage } from "../common";

// ---- The question, in huge words. Words pop in one by one. ----
export const Question: React.FC<{ text: string; accent?: string }> = ({ text, accent }) => {
  const f = useCurrentFrame();
  const words = text.split(" ");
  return (
    <Stage>
      <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: words.length > 7 ? 138 : 164, lineHeight: 0.98, letterSpacing: "-0.045em", color: C.ink }}>
        {words.map((w, i) => {
          const p = ease(interpolate(f, [i * 2, i * 2 + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
          const last = i === words.length - 1;
          return (
            <span key={i} style={{ display: "inline-block", marginRight: 26, opacity: p, transform: `translateY(${(1 - p) * 30}px)`, color: last ? accent ?? C.green : C.ink, textShadow: "0 0 40px rgba(5,7,12,.9)" }}>
              {w}
            </span>
          );
        })}
      </div>
    </Stage>
  );
};

// ---- What it checks: a short list with green squares. ----
export const Checks: React.FC<{ title: string; items: string[] }> = ({ title, items }) => (
  <Stage>
    <Appear><Label color={C.glacier} style={{ marginBottom: 30 }}>{title}</Label></Appear>
    {items.map((t, i) => (
      <Appear key={i} delay={4 + i * 9} style={{ display: "flex", alignItems: "center", gap: 28, marginBottom: 34 }}>
        <div style={{ width: 44, height: 44, background: C.green, flex: "none" }} />
        <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 84, letterSpacing: "-0.04em", lineHeight: 1, color: C.ink }}>{t}</div>
      </Appear>
    ))}
  </Stage>
);

// ---- Phone chat: the question is typed, then our card answers. ----
type Card = { label: string; big: string; bigLabel: string; color?: string; rows: [string, string][]; dated: string };
export const Chat: React.FC<{ question: string; card: Card }> = ({ question, card }) => {
  const f = useCurrentFrame();
  const typed = Math.min(question.length, Math.floor(Math.max(0, f - 4) * 1.6));
  const cardIn = ease(interpolate(f, [34, 48], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <div style={{ position: "absolute", left: STAGE.x, top: STAGE.y - 10, width: STAGE.w, height: STAGE.h + 20 }}>
      <Appear>
        <div style={{ border: `2px solid ${C.line}`, borderRadius: 40, padding: "26px 26px 30px", background: "rgba(8,12,26,.55)" }}>
          <div style={{ marginLeft: 90, background: "rgba(127,168,255,.22)", border: "2px solid rgba(127,168,255,.5)", borderRadius: "28px 28px 8px 28px", padding: "14px 24px", fontFamily: FONT.ui, fontWeight: 500, fontSize: 40, lineHeight: 1.15, color: C.ink, minHeight: 60 }}>
            {question.slice(0, typed)}
            <span style={{ opacity: Math.floor(f / 8) % 2 ? 0 : 1, color: C.green }}>|</span>
          </div>
          <div style={{ marginTop: 16, opacity: cardIn, transform: `translateY(${(1 - cardIn) * 40}px)` }}>
            <Glass style={{ padding: "20px 28px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <Label size={32} color={C.quiet}>{card.label}</Label>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 20, marginTop: 8 }}>
                <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 104, whiteSpace: "nowrap", letterSpacing: "-0.05em", lineHeight: 1, color: card.color ?? C.aurora }}>{card.big}</div>
                <div style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: 32, color: C.ink, lineHeight: 1.15 }}>{card.bigLabel}</div>
              </div>
              <div style={{ marginTop: 14 }}>
                {card.rows.map(([k, v], i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 20, borderTop: `2px solid ${C.line}`, padding: "8px 0", opacity: ease(interpolate(f, [46 + i * 6, 56 + i * 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })) }}>
                    <div style={{ fontFamily: FONT.ui, fontSize: 32, color: C.quiet, width: 250 }}>{k}</div>
                    <div style={{ fontFamily: FONT.ui, fontWeight: 600, fontSize: 34, color: C.ink, textAlign: "right", lineHeight: 1.15 }}>{v}</div>
                  </div>
                ))}
              </div>
              <div style={{ fontFamily: FONT.ui, fontWeight: 700, fontSize: 30, letterSpacing: ".05em", textTransform: "uppercase", color: C.warn, marginTop: 8 }}>{card.dated}</div>
            </Glass>
          </div>
        </div>
      </Appear>
    </div>
  );
};

// ---- Connect, three short lines. ----
export const Connect: React.FC = () => {
  const lines = ["Open ChatGPT or Claude", "Add findland.app", "Ask"];
  return (
    <Stage>
      <Appear><Label color={C.glacier} style={{ marginBottom: 34 }}>Connect once</Label></Appear>
      {lines.map((t, i) => (
        <Appear key={i} delay={6 + i * 14} style={{ display: "flex", alignItems: "center", gap: 30, marginBottom: 38 }}>
          <div style={{ width: 100, height: 100, borderRadius: 100, background: C.ink, color: C.night, fontFamily: FONT.display, fontWeight: 800, fontSize: 64, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{i + 1}</div>
          <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 84, letterSpacing: "-0.04em", lineHeight: 1, color: C.ink }}>{t}</div>
        </Appear>
      ))}
      <Appear delay={52}><div style={{ fontFamily: FONT.text, fontSize: 50, color: C.quiet }}>One address. No sign in.</div></Appear>
    </Stage>
  );
};

// ---- Same last frame on all five videos. ----
export const Series: React.FC = () => (
  <div style={{ position: "absolute", left: STAGE.x, top: STAGE.y, width: STAGE.w, height: STAGE.h, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
    <Appear dy={10}><Img src={staticFile("brand/findland.svg")} alt="FindLand" style={{ width: 640 }} /></Appear>
    <Appear delay={8} style={{ marginTop: 34 }}>
      <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 112, color: C.ink, letterSpacing: "-0.04em" }}>findland.app</div>
    </Appear>
    <Appear delay={16} style={{ marginTop: 28 }}>
      <div style={{ fontFamily: FONT.display, fontWeight: 800, fontSize: 68, lineHeight: 1.05, color: C.green, letterSpacing: "-0.03em" }}>Connect once.<br />Ask it any night, any trip.</div>
    </Appear>
    <Appear delay={24} style={{ marginTop: 26 }}>
      <Label color={C.quiet} size={34}>Works in ChatGPT and Claude</Label>
    </Appear>
    <Appear delay={30} style={{ marginTop: 22 }}>
      <div style={{ fontFamily: FONT.ui, fontSize: 28, color: C.source }}>Voice: AI generated.</div>
    </Appear>
  </div>
);
