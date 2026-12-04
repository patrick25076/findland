import { Easing } from "remotion";

export const W = 1080;
export const H = 1920;
export const FPS = 30;

// Brand tokens (docs/brand/BRAND-GUIDE.md). No new hex values.
export const C = {
  night: "#05070c",
  ink: "#f3f4f1",
  quiet: "#adb2ae",
  line: "#cbd2ce29",
  aurora: "#bdefd9",
  glacier: "#7fa8ff",
  green: "#3dffa2",
  source: "#8f9aa3",
  warn: "#f2c46b", // map colour for email: used for "less", "left", "rise"
  free: "#7ff0c3", // map colour for phone: used for "free"
  off: "#5b6577", // map colour for not reachable: used for "full"
  panel: "#0c1116b8",
};

export const FONT = {
  display: "Bricolage, 'Bricolage Grotesque', system-ui, sans-serif",
  text: "Newsreader, Georgia, serif",
  ui: "Geist, system-ui, sans-serif",
};

// Phone app safe area. Nothing a viewer must read goes outside it.
export const SAFE = { left: 60, right: 120, top: 220, bottom: 420 };
export const STAGE = { x: 60, y: 230, w: 900, h: 800 };
export const CAPTION_Y = 1060;
export const SOURCE_Y = 1400;

export const ease = Easing.bezier(0.22, 0.74, 0.22, 1);
