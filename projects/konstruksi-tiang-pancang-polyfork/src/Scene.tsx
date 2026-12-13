import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {FPS} from './timeline';
import {buildProps, type Props} from './props';
import wordsData from './words.json';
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
  props: Props;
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
  const props = buildProps();
  scene.add(props.group);
  return {renderer, scene, camera, world, props};
}


interface Word { w: string; s: number; e: number }
const WORDS = wordsData as Word[];
// chunk subtitle <=5 kata, tidak menyeberang akhir kalimat
const CHUNKS: Word[][] = [];
{
  let cur: Word[] = [];
  for (const w of WORDS) {
    cur.push(w);
    if (cur.length >= 5 || /[.?]$/.test(w.w)) { CHUNKS.push(cur); cur = []; }
  }
  if (cur.length) CHUNKS.push(cur);
}
const Subtitle: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const chunk = CHUNKS.find((c) => t >= c[0].s - 0.05 && t <= c[c.length - 1].e + 0.25);
  if (!chunk) return null;
  return (
    <div style={{position:'absolute',left:40,right:40,bottom:250,display:'flex',justifyContent:'center',pointerEvents:'none'}}>
      <div style={{fontFamily:'system-ui,-apple-system,"Segoe UI",sans-serif',fontWeight:900,fontSize:64,lineHeight:1.15,textAlign:'center',
        textShadow:'0 4px 0 rgba(23,45,32,0.85),4px 0 0 rgba(23,45,32,0.85),-4px 0 0 rgba(23,45,32,0.85),0 -4px 0 rgba(23,45,32,0.85),0 10px 26px rgba(0,0,0,0.35)'}}>
        {chunk.map((w, i) => (
          <span key={i} style={{color: t >= w.s && t <= w.e + 0.12 ? '#ffd23e' : '#ffffff'}}>{w.w}{i < chunk.length - 1 ? ' ' : ''}</span>
        ))}
      </div>
    </div>
  );
};
const Overlay: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const base: React.CSSProperties = {position:'absolute',fontFamily:'system-ui,sans-serif',pointerEvents:'none'};
  return (
    <>
      <div style={{...base,top:300,right:44,background:'rgba(20,30,24,0.72)',color:'#fff',fontWeight:800,fontSize:34,padding:'8px 18px',borderRadius:12}}>ILUSTRASI</div>
      {t < 4.31 && (
        <div style={{...base,top:360,left:50,right:50,textAlign:'center',color:'#fff',fontWeight:900,fontSize:82,lineHeight:1.12,
          textShadow:'0 5px 0 rgba(23,45,32,0.85),0 12px 30px rgba(0,0,0,0.4)'}}>
          TANAH LEMBEK KAYAK BUBUR,<br/><span style={{color:'#ffd23e'}}>KOK NGGAK AMBLES?</span>
        </div>
      )}
      {t >= 8.03 && t < 12.17 && (
        <div style={{...base,top:380,left:60,right:60,textAlign:'center',color:'#fff',fontWeight:900,fontSize:66,lineHeight:1.2,
          textShadow:'0 5px 0 rgba(23,45,32,0.85),0 12px 30px rgba(0,0,0,0.4)'}}>
          ±5 cm/tahun<br/><span style={{fontSize:40,fontWeight:700}}>sumber: Badan Geologi, ESDM</span>
        </div>
      )}
      {t >= 42.69 && t < 46.11 && (
        <div style={{...base,top:380,left:60,right:60,textAlign:'center',color:'#fff',fontWeight:900,fontSize:72,lineHeight:1.2,
          textShadow:'0 5px 0 rgba(23,45,32,0.85),0 12px 30px rgba(0,0,0,0.4)'}}>
          SNI 8460:2017<br/><span style={{fontSize:40,fontWeight:700}}>uji pembebanan fondasi tiang</span>
        </div>
      )}
    </>
  );
};

export const TiangPancangPolyfork: React.FC = () => {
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
        applyChoreo(frame / FPS, stage.world, stage.props, stage.camera);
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
      <Overlay />
      <Subtitle />
      <Audio src={staticFile('vo.mp3')} />
    </AbsoluteFill>
  );
};
