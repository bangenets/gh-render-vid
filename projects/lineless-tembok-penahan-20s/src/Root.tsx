import React from 'react';
import {Composition} from 'remotion';
import {TembokPenahan} from './Scene';
import {FPS, TOTAL_FRAMES} from './timeline';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="TembokPenahan"
      component={TembokPenahan}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
    />
  );
};
