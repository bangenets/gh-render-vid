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
import {ANIME_IMAGE} from "./animeImage";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

// Partikel debu senja deterministik (posisi tetap, gerak fungsi frame).
const DUST = Array.from({length: 42}, (_, i) => {
  const seed = (i * 2654435761) % 10000;
  return {
    x: (seed % 1000) / 1000,
    y: ((seed / 10) % 1000) / 1000,
    r: 2 + (seed % 5),
    speed: 0.4 + ((seed % 60) / 100),
    phase: (seed % 628) / 100,
  };
});

const BeatText: React.FC<{
  from: number;
  to: number;
  top: number;
  lines: string[];
  accent?: string;
  align?: "left" | "center";
}> = ({from, to, top, lines, accent, align = "center"}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const enter = spring({
    frame: frame - from,
    fps,
    config: {damping: 16, stiffness: 90, mass: 0.9},
  });
  const opacity = interpolate(
    frame,
    [from, from + 10, to - 12, to],
    [0, 1, 1, 0],
    clamp,
  );
  const rise = interpolate(enter, [0, 1], [46, 0]);
  return (
    <div
      style={{
        position: "absolute",
        top,
        left: 64,
        right: 64,
        opacity,
        transform: `translateY(${rise}px)`,
        textAlign: align,
        fontFamily: "Georgia, 'Times New Roman', serif",
        pointerEvents: "none",
      }}
    >
      {accent ? (
        <div
          style={{
            display: "inline-block",
            background: "rgba(122, 52, 24, 0.88)",
            color: "#ffe9c9",
            fontFamily: "Arial, sans-serif",
            fontWeight: 700,
            letterSpacing: 4,
            fontSize: 30,
            padding: "10px 22px",
            borderRadius: 999,
            marginBottom: 22,
          }}
        >
          {accent}
        </div>
      ) : null}
      {lines.map((line) => (
        <div
          key={line}
          style={{
            color: "#fff7e8",
            fontSize: 76,
            fontWeight: 700,
            lineHeight: 1.12,
            textShadow:
              "0 3px 0 rgba(90,40,16,0.85), 0 10px 34px rgba(60,24,8,0.75)",
          }}
        >
          {line}
        </div>
      ))}
    </div>
  );
};

const AnimeScene: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / 299;

  // Kamera: push-in perlahan menuju balok baja + geser halus.
  const camScale = interpolate(t, [0, 1], [1.03, 1.17], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });
  const camX = interpolate(t, [0, 1], [14, -26], clamp);
  const camY = interpolate(t, [0, 1], [10, -34], clamp);

  // Lapisan latar blur bergerak lebih lambat (parallax semu).
  const bgScale = interpolate(t, [0, 1], [1.32, 1.4], clamp);
  const bgX = interpolate(t, [0, 1], [-10, 12], clamp);
  const bgY = interpolate(t, [0, 1], [-6, 14], clamp);

  // Cahaya senja menguat, berkas cahaya menyapu pelan.
  const glow = interpolate(t, [0, 0.55, 1], [0.16, 0.3, 0.38], clamp);
  const rayX = interpolate(t, [0, 1], [-420, 320], clamp);

  // Burung overlay melintasi langit.
  const birdX = interpolate(frame, [18, 285], [-140, 1220], clamp);
  const birdY = 470 + Math.sin(frame / 16) * 22 - t * 70;
  const flap = Math.sin(frame / 3.2) * 9;

  const grainX = (frame * 37) % 90;
  const grainY = (frame * 53) % 90;

  return (
    <AbsoluteFill style={{backgroundColor: "#2b1a12", overflow: "hidden"}}>
      {/* Lapisan latar blur */}
      <Img
        src={ANIME_IMAGE}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          filter: "blur(26px) saturate(1.25) brightness(1.05)",
          transform: `scale(${bgScale}) translate(${bgX}px, ${bgY}px)`,
        }}
      />
      {/* Gambar utama */}
      <Img
        src={ANIME_IMAGE}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transformOrigin: "56% 52%",
          transform: `scale(${camScale}) translate(${camX}px, ${camY}px)`,
        }}
      />

      {/* Gradasi senja + berkas cahaya */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 90% 55% at 72% 38%, rgba(255,176,92,${glow}) 0%, rgba(255,140,70,0) 62%)`,
          mixBlendMode: "screen",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: -320,
          left: rayX,
          width: 340,
          height: 2400,
          background:
            "linear-gradient(90deg, rgba(255,205,140,0) 0%, rgba(255,205,140,0.20) 50%, rgba(255,205,140,0) 100%)",
          transform: "rotate(18deg)",
          mixBlendMode: "screen",
        }}
      />

      {/* Burung kecil di langit */}
      <svg
        width="1080"
        height="1920"
        style={{position: "absolute", inset: 0, opacity: 0.75}}
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const bx = birdX - i * 64;
          const by = birdY + (i % 2) * 30 + i * 7;
          const w = 17 - i * 1.6;
          return (
            <path
              key={i}
              d={`M ${bx - w} ${by + flap} Q ${bx - w / 2} ${by - 7} ${bx} ${by} Q ${bx + w / 2} ${by - 7} ${bx + w} ${by + flap}`}
              fill="none"
              stroke="#4a2c1c"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
          );
        })}
      </svg>

      {/* Debu emas melayang (foreground, gerak tercepat) */}
      <svg width="1080" height="1920" style={{position: "absolute", inset: 0}}>
        {DUST.map((d, i) => {
          const dx =
            d.x * 1080 + Math.sin(frame / 26 + d.phase) * 26 - frame * d.speed * 0.55;
          const dy =
            d.y * 1920 - ((frame * d.speed * 0.9) % 240) +
            Math.cos(frame / 31 + d.phase) * 14;
          const wrappedX = ((dx % 1160) + 1160) % 1160 - 40;
          return (
            <circle
              key={i}
              cx={wrappedX}
              cy={dy}
              r={d.r}
              fill="#ffd9a0"
              opacity={0.16 + 0.2 * Math.abs(Math.sin(frame / 22 + d.phase))}
            />
          );
        })}
      </svg>

      {/* Tiga babak teks */}
      <BeatText
        from={6}
        to={96}
        top={104}
        accent="SENJA DI LOKASI PROYEK"
        lines={["Balok seberat ini,", "siapa yang angkat?"]}
      />
      <BeatText
        from={104}
        to={198}
        top={104}
        lines={["Bukan manusia.", "Tower crane yang bekerja."]}
      />
      <BeatText
        from={206}
        to={300}
        top={1506}
        lines={["Pekerja memandu.", "Crane mengangkat."]}
      />

      {/* Grain film tipis */}
      <AbsoluteFill
        style={{
          opacity: 0.07,
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='0.9'/%3E%3C/svg%3E\")",
          backgroundPosition: `${grainX}px ${grainY}px`,
          mixBlendMode: "overlay",
        }}
      />
      {/* Vignette */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 105% 78% at 50% 46%, rgba(0,0,0,0) 58%, rgba(43,18,6,0.42) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

export const AnimeComposition: React.FC = () => (
  <Composition
    id="AnimeConstructionTest"
    component={AnimeScene}
    durationInFrames={300}
    fps={30}
    width={1080}
    height={1920}
  />
);
