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
import {BG_IMAGE, BEAM_IMAGE} from "./assets";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

// Koordinat sumber gambar 756x1344; skala ke 1080x1920 sama di kedua sumbu.
const S = 1080 / 756;
const HOOK = {x: 472, y: 700}; // titik putar pendulum (kait)
const TROLLEY = [
  {x: 463, y: 575},
  {x: 480, y: 575},
];
const HAND = {x: 543, y: 852}; // tangan pekerja pemandu (tagline)

const DUST = Array.from({length: 26}, (_, i) => ({
  x: (i * 173) % 1080,
  y: (i * 389) % 1920,
  r: 2 + (i % 3),
  speed: 6 + (i % 5) * 3,
}));

const Beat: React.FC<{
  from: number;
  to: number;
  label?: string;
  text: string;
}> = ({from, to, label, text}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const enter = spring({frame: frame - from, fps, config: {damping: 16, stiffness: 90}});
  const exit = interpolate(frame, [to - 14, to], [1, 0], clamp);
  const opacity = Math.min(enter, exit);
  if (frame < from || frame > to) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: 150,
        left: 70,
        right: 70,
        textAlign: "center",
        opacity,
        transform: `translateY(${(1 - enter) * 26}px)`,
        fontFamily: "Georgia, 'Times New Roman', serif",
        color: "#fff6e6",
        textShadow: "0 3px 18px rgba(90,45,10,0.55), 0 1px 4px rgba(90,45,10,0.6)",
      }}
    >
      {label ? (
        <div style={{fontSize: 30, letterSpacing: 6, marginBottom: 18, opacity: 0.92}}>
          {label}
        </div>
      ) : null}
      <div style={{fontSize: 58, lineHeight: 1.25, fontWeight: 600}}>{text}</div>
    </div>
  );
};

const Scene: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / 30;

  // Kamera push-in sangat pelan; subjek yang jadi bintang geraknya.
  const camScale = interpolate(frame, [0, 300], [1.0, 1.035], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });

  // Balok turun perlahan (40px sumber = 57px output) lalu berhenti halus.
  const dy = interpolate(frame, [45, 255], [0, 40], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });
  const dxBase = interpolate(frame, [45, 255], [0, -6], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });
  // Ayunan pendulum teredam di sekitar kait.
  const damp = Math.exp(-t / 4);
  const angle = 1.8 * damp * Math.sin((2 * Math.PI * t) / 2.8);
  const sway = 5 * damp * Math.sin((2 * Math.PI * t) / 2.8 - 0.6);
  const dx = dxBase + sway;

  const hookNow = {x: HOOK.x + dx, y: HOOK.y + dy};
  // Titik ikat tagline di balok, dirotasi mengelilingi kait.
  const rad = (angle * Math.PI) / 180;
  const bp = {x: 508 - HOOK.x, y: 800 - HOOK.y};
  const beamPoint = {
    x: HOOK.x + bp.x * Math.cos(rad) - bp.y * Math.sin(rad) + dx,
    y: HOOK.y + bp.x * Math.sin(rad) + bp.y * Math.cos(rad) + dy,
  };
  const rot = (pt: {x: number; y: number}) => {
    const q = {x: pt.x - HOOK.x, y: pt.y - HOOK.y};
    return {
      x: HOOK.x + q.x * Math.cos(rad) - q.y * Math.sin(rad) + dx,
      y: HOOK.y + q.x * Math.sin(rad) + q.y * Math.cos(rad) + dy,
    };
  };
  const slingL = rot({x: 438, y: 798});
  const slingR = rot({x: 504, y: 784});
  const sag = Math.max(2, 10 - dy * 0.18);
  const mid = {
    x: (beamPoint.x + HAND.x) / 2,
    y: (beamPoint.y + HAND.y) / 2 + sag,
  };

  return (
    <AbsoluteFill style={{backgroundColor: "#f2c99a", overflow: "hidden"}}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${camScale})`,
          transformOrigin: "50% 58%",
        }}
      >
        <Img
          src={BG_IMAGE}
          style={{position: "absolute", inset: 0, width: 1080, height: 1920}}
        />
        {/* Kabel utama + tagline digambar ulang, mengikuti posisi balok */}
        <svg
          viewBox="0 0 756 1344"
          preserveAspectRatio="none"
          style={{position: "absolute", inset: 0, width: 1080, height: 1920}}
        >
          <line
            x1={TROLLEY[0].x}
            y1={TROLLEY[0].y}
            x2={hookNow.x - 5}
            y2={hookNow.y - 16}
            stroke="#4a3826"
            strokeWidth={1.7}
            opacity={0.88}
          />
          <line
            x1={TROLLEY[1].x}
            y1={TROLLEY[1].y}
            x2={hookNow.x + 6}
            y2={hookNow.y - 16}
            stroke="#4a3826"
            strokeWidth={1.7}
            opacity={0.88}
          />
          <line x1={hookNow.x - 2} y1={hookNow.y + 18} x2={slingL.x} y2={slingL.y} stroke="#4a3826" strokeWidth={1.8} opacity={0.9} />
          <line x1={hookNow.x + 2} y1={hookNow.y + 18} x2={slingR.x} y2={slingR.y} stroke="#4a3826" strokeWidth={1.8} opacity={0.9} />
          <path
            d={`M ${beamPoint.x} ${beamPoint.y} Q ${mid.x} ${mid.y} ${HAND.x} ${HAND.y}`}
            fill="none"
            stroke="#4a3826"
            strokeWidth={1.5}
            opacity={0.85}
          />
        </svg>
        {/* Lapisan cutout balok + kait + sling */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `translate(${dx * S}px, ${dy * S}px) rotate(${angle}deg)`,
            transformOrigin: `${HOOK.x * S}px ${HOOK.y * S}px`,
          }}
        >
          <Img
            src={BEAM_IMAGE}
            style={{
              position: "absolute",
              left: 398 * S,
              top: 674 * S,
              width: 158 * S,
              height: 158 * S,
            }}
          />
        </div>
        {/* Debu emas senja */}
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
              backgroundColor: "rgba(255,214,150,0.5)",
            }}
          />
        ))}
      </div>
      {/* Vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(70,35,10,0.28) 100%)",
        }}
      />
      <Beat
        from={8}
        to={105}
        label="SENJA DI LOKASI PROYEK"
        text="Balok seberat ini, siapa yang angkat?"
      />
      <Beat from={112} to={205} text="Bukan manusia. Tower crane yang bekerja." />
      <Beat from={212} to={298} text="Pekerja memandu. Crane mengangkat." />
    </AbsoluteFill>
  );
};

export const AnimeCutoutComposition: React.FC = () => (
  <Composition
    id="AnimeCutoutTest"
    component={Scene}
    durationInFrames={300}
    fps={30}
    width={1080}
    height={1920}
  />
);
