import React from 'react';
import {Composition} from 'remotion';
import {KampungPolyfork} from './Scene';
import {FPS, TOTAL_FRAMES} from './timeline';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="KampungPolyfork"
      component={KampungPolyfork}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
    />
  );
};
