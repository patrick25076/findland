import { continueRender, delayRender, staticFile } from "remotion";

const faces: [string, string, string][] = [
  ["Bricolage", "fonts/bricolage.woff2", "200 800"],
  ["Geist", "fonts/geist.woff2", "100 900"],
  ["Newsreader", "fonts/newsreader.woff2", "200 800"],
];

let started = false;
export const loadFonts = () => {
  if (started) return;
  started = true;
  const handle = delayRender("fonts");
  Promise.all(
    faces.map(async ([family, file, weight]) => {
      const f = new FontFace(family, `url(${staticFile(file)}) format('woff2')`, { weight });
      await f.load();
      document.fonts.add(f);
    }),
  )
    .catch((e) => console.error("font load failed", e))
    .finally(() => continueRender(handle));
};
