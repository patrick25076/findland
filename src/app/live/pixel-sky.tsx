"use client";

import { useEffect, useRef } from "react";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// The FindLand night sky: a Bayer-dithered aurora band with a few stars, drawn small and scaled up with crisp
// pixels, about 8 frames a second. Still for reduced motion.
export function PixelSky({ className = "", strength = 1 }: { className?: string; strength?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t0 = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hash = (x: number, y: number) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return n - Math.floor(n);
    };
    const draw = () => {
      const w = Math.max(12, Math.ceil(c.clientWidth / 7));
      const h = Math.max(5, Math.ceil(c.clientHeight / 7));
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      const t = (Date.now() - t0) / 1000;
      const img = g.createImageData(w, h);
      const d = img.data;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const v = y / h;
          const i = (y * w + x) * 4;
          const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
          const mid = 0.42 + 0.2 * Math.sin(u * 5.3 + t * 0.22) + 0.1 * Math.sin(u * 12.7 - t * 0.37);
          let a = Math.exp(-Math.abs(v - mid) * 6) * (0.5 + 0.5 * Math.sin(u * 29 + t * 0.6 + Math.sin(u * 6.1 + t * 0.1) * 2.4)) * strength;
          a = Math.floor(Math.min(1, a) * 4 + th) / 4;
          const star = hash(x, y) > 0.988 && v < 0.6;
          if (star) a = Math.max(a, 0.45 + 0.4 * Math.sin(t * 1.6 + x));
          d[i] = star ? 230 : 70 + 120 * v;
          d[i + 1] = star ? 240 : 230;
          d[i + 2] = star ? 255 : 170 + 60 * v;
          d[i + 3] = 255 * a;
        }
      }
      g.putImageData(img, 0, 0);
      if (!still) timer = setTimeout(() => requestAnimationFrame(draw), 120);
    };
    requestAnimationFrame(draw);
    return () => clearTimeout(timer);
  }, [strength]);
  return <canvas ref={ref} aria-hidden="true" className={`live-sky ${className}`} />;
}
