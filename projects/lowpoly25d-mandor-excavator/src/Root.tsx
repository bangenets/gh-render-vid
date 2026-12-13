import React from 'react';
import {Composition} from 'remotion';
import {LowpolyMandor} from './Scene';
import {FPS, TOTAL_FRAMES} from './timeline';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="LowpolyMandor"
      component={LowpolyMandor}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
    />
  );
};
