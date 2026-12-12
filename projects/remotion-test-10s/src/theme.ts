// theme.ts — satu sumber warna & easing untuk komposisi test.
// Aturan 9 adaptasi claude-remotion-skill: jangan warna/easing inline.
import { Easing } from "remotion";

export const theme = {
  bgTop: "#0f2027",
  bgBottom: "#2c5364",
  accent: "#ffd166",
  accent2: "#06d6a0",
  text: "#ffffff",
  muted: "#cfe8ef",
  easeOut: Easing.bezier(0.22, 1, 0.36, 1),
  easeInOut: Easing.bezier(0.65, 0, 0.35, 1),
  easeIn: Easing.bezier(0.55, 0, 0.55, 0.2),
};
