import React from "react";
import {
  AbsoluteFill,
  Composition,
  Easing,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {ARM_IMAGE, BG1_IMAGE, BG2_IMAGE, BG3_IMAGE, PANEL_IMAGE} from "./assets";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};
const S = 1080 / 756; // skala sumber 756x1344 -> 1080x1920
const SCENE = 150; // 5 detik per babak
const FADE = 22; // crossfade antar-babak

const DUST = Array.from({length: 24}, (_, i) => ({
  x: (i * 173) % 1080,
  y: (i * 389) % 1920,
  r: 2 + (i % 3),
  speed: 6 + (i % 5) * 3,
}));

const Caption: React.FC<{step: string; text: string; lf: number}> = ({
  step,
  text,
  lf,
}) => {
  const {fps} = useVideoConfig();
  const enter = spring({frame: lf - 6, fps, config: {damping: 16, stiffness: 90}});
  const exit = interpolate(lf, [SCENE - 16, SCENE], [1, 0], clamp);
  const opacity = Math.min(enter, exit);
  return (
    <div
      style={{
        position: "absolute",
        top: 140,
        left: 70,
        right: 70,
        textAlign: "center",
        opacity,
        transform: `translateY(${(1 - enter) * 26}px)`,
        fontFamily: "Georgia, 'Times New Roman', serif",
        color: "#fff6e6",
        textShadow: "0 3px 20px rgba(80,38,8,0.85), 0 1px 5px rgba(80,38,8,0.9)",
      }}
    >
      <div style={{fontSize: 36, letterSpacing: 7, marginBottom: 16, fontWeight: 700}}>{step}</div>
      <div style={{fontSize: 56, lineHeight: 1.25, fontWeight: 600}}>{text}</div>
    </div>
  );
};

// Kerangka satu babak: kamera push-in pelan + crossfade masuk/keluar.
const SceneShell: React.FC<{
  index: number;
  children: (lf: number) => React.ReactNode;
}> = ({index, children}) => {
  const frame = useCurrentFrame();
  const start = index * SCENE;
  const lf = frame - start;
  if (lf < -FADE || lf > SCENE + FADE) return null;
  const fadeIn = index === 0 ? 1 : interpolate(lf, [-FADE, 0], [0, 1], clamp);
  const fadeOut =
    index === 2 ? 1 : interpolate(lf, [SCENE, SCENE + FADE], [1, 0], clamp);
  const cam = interpolate(lf, [0, SCENE], [1.0, 1.04], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });
  return (
    <AbsoluteFill style={{opacity: Math.min(fadeIn, fadeOut)}}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${cam})`,
          transformOrigin: "50% 60%",
        }}
      >
        {children(Math.max(0, Math.min(SCENE, lf)))}
      </div>
    </AbsoluteFill>
  );
};

const Bg: React.FC<{src: string}> = ({src}) => (
  <Img src={src} style={{position: "absolute", inset: 0, width: 1080, height: 1920}} />
);

const Svg: React.FC<{children: React.ReactNode}> = ({children}) => (
  <svg
    viewBox="0 0 756 1344"
    preserveAspectRatio="none"
    style={{position: "absolute", inset: 0, width: 1080, height: 1920}}
  >
    {children}
  </svg>
);

// ---- Babak 1: tanah kosong, garis batas tergambar, lengan ekskavator menggali
const Scene1: React.FC<{lf: number}> = ({lf}) => {
  const t = lf / 30;
  const draw = interpolate(lf, [8, 80], [100, 0], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });
  const clear = interpolate(lf, [20, 140], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.quad),
  });
  // Siklus gali: lengan berputar di poros bodi ekskavator.
  const angle = interpolate(
    lf,
    [0, 38, 75, 112, 150],
    [2.6, -2.2, 2.6, -2.2, 0.4],
    {...clamp, easing: Easing.inOut(Easing.sin)},
  );
  const puff = (lf % 75) / 75;
  return (
    <>
      <Bg src={BG1_IMAGE} />
      <Svg>
        <ellipse
          cx={360}
          cy={725}
          rx={40 + clear * 130}
          ry={14 + clear * 42}
          fill="rgba(255,226,170,0.16)"
        />
        <polyline
          points="65,828 170,665 250,602 405,608 492,598 538,742 610,828"
          fill="none"
          stroke="#ff7a2f"
          strokeWidth={2.6}
          pathLength={100}
          strokeDasharray={100}
          strokeDashoffset={draw}
          opacity={0.95}
        />
        {[
          {x: 405, y: 596, at: 55},
          {x: 538, y: 720, at: 75},
        ].map((f, i) => {
          const pop = interpolate(lf, [f.at, f.at + 12], [0, 1], {
            ...clamp,
            easing: Easing.out(Easing.back(2)),
          });
          return (
            <g key={i} transform={`translate(${f.x} ${f.y}) scale(${pop})`}>
              <line x1={0} y1={0} x2={0} y2={26} stroke="#7a4a22" strokeWidth={2.4} />
              <polygon points="0,0 20,6 0,13" fill="#ff5a26" />
            </g>
          );
        })}
        {/* Debu di bucket saat menggali */}
        <circle
          cx={500 + puff * 26}
          cy={642 - puff * 16}
          r={6 + puff * 20}
          fill={`rgba(232,196,150,${0.34 * (1 - puff)})`}
        />
      </Svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `rotate(${angle}deg)`,
          transformOrigin: `${605 * S}px ${520 * S}px`,
        }}
      >
        <Img
          src={ARM_IMAGE}
          style={{
            position: "absolute",
            left: 470 * S,
            top: 455 * S,
            width: 150 * S,
            height: 195 * S,
          }}
        />
      </div>
      <Caption step="LANGKAH 1" text="Tanah kosong, lahan ditandai." lf={lf} />
      <span style={{display: "none"}}>{t}</span>
    </>
  );
};

// ---- Babak 2: fondasi dicor, aliran beton + isi bekisting naik
const Scene2: React.FC<{lf: number}> = ({lf}) => {
  const fill = interpolate(lf, [15, 135], [0, 1], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });
  const streamW = 5 + Math.sin(lf / 3.2) * 1.1;
  const sweepY = interpolate(lf, [30, 140], [1150, 960], clamp);
  return (
    <>
      <Bg src={BG2_IMAGE} />
      <Svg>
        {/* Permukaan beton di dalam bekisting naik */}
        <defs>
          <clipPath id="formTop">
            <polygon points="452,852 560,834 628,854 522,880" />
          </clipPath>
        </defs>
        <g clipPath="url(#formTop)">
          <rect
            x={440}
            y={880 - fill * 22}
            width={200}
            height={40}
            fill="rgba(178,170,158,0.5)"
          />
        </g>
        <polygon
          points="445,880 628,854 628,908 445,934"
          fill={`rgba(160,152,140,${fill * 0.1})`}
        />
        {/* Aliran beton dari chute mixer ke bekisting */}
        <path
          d="M 550 790 Q 538 824 524 852"
          fill="none"
          stroke="#bdb2a2"
          strokeWidth={streamW}
          strokeLinecap="round"
          strokeDasharray="16 5"
          strokeDashoffset={-lf * 2.4}
          opacity={0.85}
        />
        {[0, 1, 2, 3].map((i) => {
          const p = ((lf + i * 9) % 36) / 36;
          return (
            <circle
              key={i}
              cx={524 + Math.sin(i * 2.4) * 16 * p}
              cy={852 - p * 14}
              r={2.4 + p * 3}
              fill={`rgba(201,192,178,${0.75 * (1 - p)})`}
            />
          );
        })}
        {/* Sapuan cahaya naik di tulangan kolom depan */}
        <rect x={556} y={sweepY} width={72} height={26} fill="rgba(255,230,180,0.20)" />
      </Svg>
      <Caption step="LANGKAH 2" text="Fondasi dicor dari mixer." lf={lf} />
    </>
  );
};

// ---- Babak 3: panel bekisting kolom turun diangkat crane
const Scene3: React.FC<{lf: number}> = ({lf}) => {
  const t = lf / 30;
  const dy = interpolate(lf, [8, 132], [-52, 20], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });
  const damp = Math.exp(-t / 3.2);
  const sway = 4.5 * damp * Math.sin((2 * Math.PI * t) / 2.6);
  const angle = 1.5 * damp * Math.sin((2 * Math.PI * t) / 2.6 - 0.5);
  const hook = {x: 472 + sway, y: 585 + dy};
  const cornerL = {x: 448 + sway, y: 648 + dy};
  const cornerR = {x: 498 + sway, y: 644 + dy};
  const sweepY = interpolate(lf, [25, 140], [900, 670], clamp);
  return (
    <>
      <Bg src={BG3_IMAGE} />
      <Svg>
        <rect x={298} y={sweepY} width={58} height={30} fill="rgba(255,230,180,0.18)" />
        {/* Kabel crane ke kait */}
        <line x1={478} y1={450} x2={hook.x - 4} y2={hook.y - 14} stroke="#5a4630" strokeWidth={1.3} opacity={0.8} />
        <line x1={486} y1={450} x2={hook.x + 5} y2={hook.y - 14} stroke="#5a4630" strokeWidth={1.3} opacity={0.8} />
        {/* Sling kait ke panel */}
        <line x1={hook.x} y1={hook.y + 16} x2={cornerL.x} y2={cornerL.y} stroke="#5a4630" strokeWidth={1.5} opacity={0.85} />
        <line x1={hook.x} y1={hook.y + 16} x2={cornerR.x} y2={cornerR.y} stroke="#5a4630" strokeWidth={1.5} opacity={0.85} />
        {/* Tagline ke tangan pekerja pemandu */}
        <path
          d={`M ${440 + sway} ${745 + dy} Q ${(440 + sway + 408) / 2} ${(745 + dy + 806) / 2 + 8} 408 806`}
          fill="none"
          stroke="#5a4630"
          strokeWidth={1.3}
          opacity={0.8}
        />
        <path
          d={`M ${504 + sway} ${740 + dy} Q ${(504 + sway + 534) / 2} ${(740 + dy + 792) / 2 + 8} 528 792`}
          fill="none"
          stroke="#5a4630"
          strokeWidth={1.3}
          opacity={0.8}
        />
      </Svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `translate(${sway * S}px, ${dy * S}px) rotate(${angle}deg)`,
          transformOrigin: `${472 * S}px ${585 * S}px`,
        }}
      >
        <Img
          src={PANEL_IMAGE}
          style={{
            position: "absolute",
            left: 428 * S,
            top: 562 * S,
            width: 86 * S,
            height: 244 * S,
          }}
        />
      </div>
      <Caption
        step="LANGKAH 3"
        text="Panel bekisting kolom diangkat crane."
        lf={lf}
      />
    </>
  );
};

const Scene: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  return (
    <AbsoluteFill style={{backgroundColor: "#f2c99a", overflow: "hidden"}}>
      <SceneShell index={0}>{(lf) => <Scene1 lf={lf} />}</SceneShell>
      <SceneShell index={1}>{(lf) => <Scene2 lf={lf} />}</SceneShell>
      <SceneShell index={2}>{(lf) => <Scene3 lf={lf} />}</SceneShell>
      {DUST.map((p, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: p.x + Math.sin(t * 0.7 + i) * 14,
            top: (p.y - t * p.speed + 1920) % 1920,
            width: p.r,
            height: p.r,
            borderRadius: "50%",
            backgroundColor: "rgba(255,214,150,0.45)",
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(70,35,10,0.26) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

export const Anime3StepComposition: React.FC = () => (
  <Composition
    id="Anime3StepTest"
    component={Scene}
    durationInFrames={450}
    fps={30}
    width={1080}
    height={1920}
  />
);
