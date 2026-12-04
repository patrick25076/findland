import React from "react";
import { Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Background, Appear, type Word } from "./common";
import { Captions } from "./Captions";
import { Big, Clock, Bars, Tip, Say } from "./scenes/basic";
import { MapScene, LineChart, Matrix, NextFree } from "./scenes/data";
import { Shots, End } from "./scenes/shots";
import { C, FONT, FPS, STAGE, SOURCE_Y } from "./theme";
import { loadFonts } from "./fonts";
import { Question, Checks, Chat, Connect, Series } from "./scenes/habit";

export type SceneProps = {
  kind: string;
  from: number; // frames
  dur: number; // frames
  audio?: string;
  words: Word[]; // seconds from the start of this scene
  source?: string;
  credit?: string;
  photo?: string;
  data: any;
};
export type VideoProps = { id: string; total: number; scenes: SceneProps[] };

const Body: React.FC<{ s: SceneProps }> = ({ s }) => {
  const d = s.data;
  switch (s.kind) {
    case "big": return <Big {...d} />;
    case "clock": return <Clock {...d} />;
    case "bars": return <Bars {...d} />;
    case "tip": return <Tip {...d} />;
    case "say": return <Say {...d} />;
    case "map": return <MapScene {...d} />;
    case "line": return <LineChart {...d} />;
    case "matrix": return <Matrix {...d} />;
    case "nextfree": return <NextFree {...d} />;
    case "shots": return <Shots {...d} dur={s.dur} />;
    case "end": return <End {...d} />;
    case "question": return <Question {...d} />;
    case "checks": return <Checks {...d} />;
    case "chat": return <Chat {...d} />;
    case "connect": return <Connect />;
    case "series": return <Series />;
    default: return null;
  }
};

const SourceLine: React.FC<{ text: string; credit?: string }> = ({ text, credit }) => (
  <Appear delay={10} style={{ position: "absolute", left: STAGE.x, top: SOURCE_Y, width: STAGE.w }}>
    <div style={{ fontFamily: FONT.ui, fontSize: 30, lineHeight: 1.25, color: "#aab3bb", textShadow: "0 0 10px #05070c, 0 0 4px #05070c" }}>
      {text}
      {credit && <div style={{ marginTop: 4, color: C.source, fontSize: 26 }}>{credit}</div>}
    </div>
  </Appear>
);

// A licensed photo, dimmed behind the stage. Its credit is shown in the source line of the same scene.
const PhotoBack: React.FC<{ src: string }> = ({ src }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 0.55 }}>
      <Img src={staticFile(src)} style={{ position: "absolute", left: -260 - f * 0.6, top: 0, height: 1300, width: "auto", filter: "saturate(.9)" }} />
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(5,7,12,.85) 0%, rgba(5,7,12,.45) 22%, rgba(5,7,12,.5) 50%, rgba(5,7,12,1) 74%)" }} />
    </div>
  );
};

export const Video: React.FC<VideoProps> = ({ scenes }) => {
  loadFonts();
  const frame = useCurrentFrame();
  // all words on one clock, for captions
  const words = React.useMemo(
    () => scenes.flatMap((s) => s.words.map((w) => ({ w: w.w, s: s.from / FPS + w.s, e: s.from / FPS + w.e }))),
    [scenes],
  );
  return (
    <div style={{ width: 1080, height: 1920, position: "relative", overflow: "hidden" }}>
      <Background />
      {scenes.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={s.dur}>
          {s.photo && <PhotoBack src={s.photo} />}
          <Body s={s} />
          {s.audio && (
            <Sequence from={(s as any).lead ?? 0}>
              <Audio src={staticFile(s.audio)} />
            </Sequence>
          )}
          {s.source && <SourceLine text={s.source} credit={s.credit} />}
        </Sequence>
      ))}
      {scenes.length > 0 && <Captions words={words} />}
      {/* thin progress line at the very top of the stage area */}
      <div style={{ position: "absolute", left: 60, top: 196, width: 900 * Math.min(1, frame / Math.max(1, scenes[scenes.length - 1].from + scenes[scenes.length - 1].dur)), height: 4, background: C.green, opacity: 0.7 }} />
    </div>
  );
};
