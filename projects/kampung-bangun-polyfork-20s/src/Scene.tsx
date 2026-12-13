import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {FPS, captionAt} from './timeline';
import {ASSET_IDS, buildWorld, type Assets, type World} from './world';
import {applyChoreo} from './choreo';

// Kampung Bangun Polyfork 20 detik 9:16, 7 shot = 7 camera view terkunci.
// Three.js imperatif: GLB dimuat dari staticFile (public/assets, hasil
// scripts/fetch-assets.mjs), delayRender sampai semua termuat, lalu tiap
// frame dirender sinkron dari fungsi murni t = frame / FPS.

interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  world: World;
}

let stagePromise: Promise<Stage> | null = null;
let stageCanvas: HTMLCanvasElement | null = null;

async function loadStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true});
  renderer.setSize(1080, 1920, false);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c9e6dd');
  scene.fog = new THREE.Fog('#d8ecd9', 34, 78);
  const camera = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 220);

  scene.add(new THREE.HemisphereLight('#fff3d8', '#55703f', 1.25));
  const sun = new THREE.DirectionalLight('#ffe3ae', 2.7);
  sun.position.set(14, 20, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#bfe0ff', 0.55);
  fill.position.set(-10, 8, 14);
  scene.add(fill);

  const loader = new GLTFLoader();
  const assets: Assets = new Map();
  await Promise.all(
    ASSET_IDS.map(async (id) => {
      const gltf: GLTF = await loader.loadAsync(staticFile(`assets/${id}.glb`));
      assets.set(id, gltf);
    }),
  );
  const world = buildWorld(assets);
  scene.add(world.group);
  return {renderer, scene, camera, world};
}

const Caption: React.FC = () => {
  const frame = useCurrentFrame();
  const cap = captionAt(frame / FPS);
  if (!cap) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 235,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontWeight: 900,
          fontSize: cap.text.length > 12 ? 70 : cap.text.length > 10 ? 82 : 92,
          letterSpacing: 1,
          color: '#ffffff',
          WebkitTextStroke: '3px rgba(23,45,32,0.9)',
          textShadow:
            '0 4px 0 rgba(23,45,32,0.85), 4px 0 0 rgba(23,45,32,0.85), -4px 0 0 rgba(23,45,32,0.85), 0 -4px 0 rgba(23,45,32,0.85), 0 10px 26px rgba(0,0,0,0.35)',
          transform: `scale(${Math.min(1.08, cap.pop)})`,
          whiteSpace: 'nowrap',
        }}
      >
        {cap.text}
      </div>
    </div>
  );
};

export const KampungPolyfork: React.FC = () => {
  const frame = useCurrentFrame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ready = useMemo(() => delayRender(`kampung polyfork frame ${frame}`), [frame]);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) {
      continueRender(ready);
      return;
    }
    if (!stagePromise || stageCanvas !== canvas) {
      stageCanvas = canvas;
      stagePromise = loadStage(canvas);
    }
    stagePromise
      .then((stage) => {
        if (cancelled) return;
        applyChoreo(frame / FPS, stage.world, stage.camera);
        stage.renderer.render(stage.scene, stage.camera);
        (stage.renderer.getContext() as WebGL2RenderingContext).finish();
        continueRender(ready);
      })
      .catch((e) => {
        // Gagal muat aset harus gagal keras, bukan frame kosong diam-diam.
        console.error(e);
        continueRender(ready);
        throw e;
      });
    return () => {
      cancelled = true;
    };
  }, [frame, ready]);

  return (
    <AbsoluteFill style={{backgroundColor: '#c9e6dd'}}>
      <canvas ref={canvasRef} width={1080} height={1920} style={{width: 1080, height: 1920}} />
      <Caption />
    </AbsoluteFill>
  );
};
