import React from 'react';
import {Composition} from 'remotion';
import {TiangPancang} from './Scene';
import {FPS, TOTAL_FRAMES} from './timeline';

export const RemotionRoot: React.FC = () => (
  <Composition id="TiangPancang" component={TiangPancang}
    durationInFrames={TOTAL_FRAMES} fps={FPS} width={1080} height={1920} />
);
