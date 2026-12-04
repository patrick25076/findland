import React from "react";
import { Composition } from "remotion";
import { Video, type VideoProps } from "./Video";
import { Demo } from "./Demo";
import { Screen, SCREEN_FRAMES } from "./Screen";
import { FPS } from "./theme";

const empty: VideoProps = { id: "empty", total: 90, scenes: [] };

export const Root: React.FC = () => (
  <>
    <Composition
      id="Video"
      component={Video as any}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={90}
      defaultProps={empty}
      calculateMetadata={({ props }: { props: VideoProps }) => ({ durationInFrames: Math.max(30, props.total) })}
    />
    <Composition id="Demo20" component={Demo as any} width={1920} height={1080} fps={FPS} durationInFrames={600} defaultProps={{ vertical: false }} />
    <Composition id="Demo20V" component={Demo as any} width={1080} height={1920} fps={FPS} durationInFrames={600} defaultProps={{ vertical: true }} />
    <Composition id="Screen" component={Screen as any} width={1920} height={1080} fps={FPS} durationInFrames={SCREEN_FRAMES} defaultProps={{ vertical: false }} />
    <Composition id="ScreenV" component={Screen as any} width={1080} height={1920} fps={FPS} durationInFrames={SCREEN_FRAMES} defaultProps={{ vertical: true }} />
  </>
);
