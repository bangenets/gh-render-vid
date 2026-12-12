import {
  AbsoluteFill,
  Composition,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { theme } from "./theme";

// 10 detik, 1080x1920, 30fps. Semua motion fungsi murni dari frame.
const FPS = 30;
const DURATION = 10 * FPS;

const Scene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const sunEnter = spring({ frame, fps, config: { damping: 16, stiffness: 90 } });
  const sunY = interpolate(sunEnter, [0, 1], [420, 200]);
  const sunScale = interpolate(sunEnter, [0, 1], [0.55, 1]) +
    Math.sin(t * Math.PI) * 0.03;

  const cloud1X = interpolate(frame, [0, DURATION], [-380, 1120]);
  const cloud2X = interpolate(frame, [0, DURATION], [1120, -380]);

  const ballX = interpolate(frame, [0, DURATION], [40, 870], {
    easing: theme.easeInOut,
  });
  const ballY = 1560 - Math.abs(Math.sin(t * Math.PI * 1.5)) * 130;
  const ballRotate = interpolate(frame, [0, DURATION], [0, 1080]);

  const progress = interpolate(frame, [0, DURATION], [0, 800]);

  const lines = [
    { text: "REMOTION", delay: 8, size: 150, color: theme.text },
    { text: "GITHUB ACTIONS", delay: 16, size: 92, color: theme.accent },
    { text: "RENDER TEST", delay: 24, size: 92, color: theme.text },
  ];

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(180deg, ${theme.bgTop}, ${theme.bgBottom})`,
        overflow: "hidden",
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 390,
          top: sunY,
          width: 300,
          height: 300,
          borderRadius: "50%",
          background: `radial-gradient(circle, #ffe29a 0%, ${theme.accent} 70%)`,
          transform: `scale(${sunScale})`,
          boxShadow: "0 0 140px 40px rgba(255,209,102,0.45)",
        }}
      />
      <div style={{ position: "absolute", left: cloud1X, top: 620, width: 340, height: 110, borderRadius: 60, background: "rgba(255,255,255,0.88)" }} />
      <div style={{ position: "absolute", left: cloud2X, top: 800, width: 260, height: 86, borderRadius: 48, background: "rgba(255,255,255,0.75)" }} />

      <div
        style={{
          position: "absolute",
          left: 70,
          top: 1010,
          width: 940,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {lines.map((line) => {
          const enter = spring({
            frame: frame - line.delay,
            fps,
            config: { damping: 100, stiffness: 220 },
          });
          return (
            <div
              key={line.text}
              style={{
                fontSize: line.size,
                fontWeight: 900,
                letterSpacing: 4,
                lineHeight: 1.12,
                color: line.color,
                opacity: interpolate(enter, [0, 1], [0, 1]),
                transform: `translateY(${interpolate(enter, [0, 1], [80, 0])}px) scale(${interpolate(enter, [0, 1], [0.86, 1])})`,
                textShadow: "0 10px 40px rgba(0,0,0,0.45)",
                whiteSpace: "nowrap",
              }}
            >
              {line.text}
            </div>
          );
        })}
        <div
          style={{
            marginTop: 36,
            fontSize: 46,
            fontWeight: 600,
            color: theme.muted,
            opacity: interpolate(frame, [36, 54], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          1080 x 1920 · 30 fps · 10 seconds
        </div>
      </div>

      <div style={{ position: "absolute", left: 140, top: 1430, width: 800, height: 44, borderRadius: 22, background: "rgba(255,255,255,0.22)" }} />
      <div style={{ position: "absolute", left: 140, top: 1430, width: progress, height: 44, borderRadius: 22, background: theme.accent2 }} />

      <div style={{ position: "absolute", left: -320, top: 1580, width: 1400, height: 520, borderRadius: "50%", background: "#14213d" }} />
      <div
        style={{
          position: "absolute",
          left: ballX,
          top: ballY,
          width: 170,
          height: 170,
          borderRadius: "50%",
          background: "radial-gradient(circle at 35% 30%, #ff8fab 0%, #ef476f 65%)",
          transform: `rotate(${ballRotate}deg)`,
          boxShadow: "0 24px 40px rgba(0,0,0,0.4)",
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 68, width: 170, height: 34, background: "rgba(255,255,255,0.85)" }} />
      </div>
    </AbsoluteFill>
  );
};

export const RemotionTestComposition = () => {
  return (
    <Composition
      id="RemotionTest"
      component={Scene}
      durationInFrames={DURATION}
      fps={FPS}
      width={1080}
      height={1920}
    />
  );
};
