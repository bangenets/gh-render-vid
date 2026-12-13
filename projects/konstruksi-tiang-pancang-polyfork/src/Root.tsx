import React from 'react';
import {Composition} from 'remotion';
import {TiangPancangPolyfork} from './Scene';
import {FPS, TOTAL_FRAMES} from './timeline';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="TiangPancangPolyfork"
      component={TiangPancangPolyfork}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
    />
  );
};
