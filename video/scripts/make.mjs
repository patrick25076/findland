// One command per video:  node scripts/make.mjs data/<video>.json [--no-voice] [--no-render] [--still-only]
// Needs OPENAI_API_KEY in the environment for the voice (never printed). Voice files are made once and kept in public/voice/<id>/.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
if (!file) throw new Error("usage: node scripts/make.mjs data/<video>.json");
const flag = (n) => args.includes(`--${n}`);
const FPS = 30;
const LEAD = 0.15; // seconds of quiet before a scene's voice
const TAIL = 0.25; // seconds of quiet after it

const spec = JSON.parse(fs.readFileSync(path.resolve(root, file), "utf8"));
const id = spec.id;
const vdir = path.join(root, "public", "voice", id);
fs.mkdirSync(vdir, { recursive: true });
fs.mkdirSync(path.join(root, "out"), { recursive: true });
fs.mkdirSync(path.join(root, "data", "build"), { recursive: true });

const voice = { model: "gpt-4o-mini-tts", voice: "marin", fallbackVoice: "coral", instructions: "Calm, warm, natural. A friendly local speaking to one person at a normal pace. Plain, not salesy. Say numbers clearly.", ...spec.voice };
const key = process.env.OPENAI_API_KEY;
const useVoice = !flag("no-voice") && !!key;
if (!useVoice) console.log(`[voice] ${flag("no-voice") ? "off by flag" : "OPENAI_API_KEY not set"}: using timed placeholder narration (silent)`);

const sha = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);
const probe = (f) => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());

async function tts(text, out) {
  const t0 = Date.now();
  for (const v of [voice.voice, voice.fallbackVoice]) {
    const r = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: voice.model, voice: v, input: text, instructions: voice.instructions, response_format: "mp3" }),
      signal: AbortSignal.timeout(60000),
    });
    if (r.ok) {
      fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
      console.log(`[openai] speech ${voice.model}/${v} ${text.length} chars ${Date.now() - t0} ms ok`);
      return;
    }
    console.log(`[openai] speech voice ${v} status ${r.status} ${Date.now() - t0} ms`);
  }
  throw new Error("speech failed");
}

async function transcribe(mp3) {
  const t0 = Date.now();
  const fd = new FormData();
  fd.append("model", "whisper-1");
  fd.append("response_format", "verbose_json");
  fd.append("timestamp_granularities[]", "word");
  fd.append("file", new Blob([fs.readFileSync(mp3)], { type: "audio/mpeg" }), "a.mp3");
  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd, signal: AbortSignal.timeout(60000) });
  console.log(`[openai] whisper word times ${Date.now() - t0} ms ${r.ok ? "ok" : "error " + r.status}`);
  if (!r.ok) return null;
  return (await r.json()).words ?? null;
}

// Give each shown word a time, by character position inside the real spoken words.
function align(show, heard, dur) {
  const sw = show.split(/\s+/).filter(Boolean);
  const total = sw.reduce((n, w) => n + w.length, 0);
  const hc = heard.map((h) => h.word.trim().length);
  const hTotal = hc.reduce((a, b) => a + b, 0);
  const at = (frac) => {
    // time at a fraction of the spoken characters
    let target = frac * hTotal, acc = 0;
    for (let i = 0; i < heard.length; i++) {
      if (target <= acc + hc[i] || i === heard.length - 1) {
        const p = hc[i] ? Math.min(1, Math.max(0, (target - acc) / hc[i])) : 0;
        return heard[i].start + p * (heard[i].end - heard[i].start);
      }
      acc += hc[i];
    }
    return dur;
  };
  let acc = 0;
  return sw.map((w) => {
    const s = at(acc / total);
    acc += w.length;
    const e = at(acc / total);
    return { w, s: s + LEAD, e: Math.max(e, s + 0.12) + LEAD };
  });
}

function estimate(show) {
  const sw = show.split(/\s+/).filter(Boolean);
  let t = 0;
  const words = sw.map((w) => {
    const s = t;
    t += 0.09 + 0.065 * w.length + (/[.,!?:;]$/.test(w) ? 0.22 : 0);
    return { w, s: s + LEAD, e: t - (/[.,!?:;]$/.test(w) ? 0.2 : 0) + LEAD };
  });
  return { words, dur: t };
}

const scenes = [];
let cursor = 0;
for (let i = 0; i < spec.scenes.length; i++) {
  const sc = spec.scenes[i];
  let words = [], audio, speech = 0;
  if (sc.say) {
    const show = sc.show ?? sc.say;
    const mp3 = path.join(vdir, `${i}.mp3`);
    const meta = path.join(vdir, `${i}.json`);
    const h = sha(JSON.stringify([voice.model, voice.voice, voice.instructions, sc.say]));
    let cached = fs.existsSync(mp3) && fs.existsSync(meta) ? JSON.parse(fs.readFileSync(meta, "utf8")) : null;
    if (useVoice && (!cached || cached.hash !== h)) {
      await tts(sc.say, mp3);
      const heard = await transcribe(mp3);
      cached = { hash: h, heard };
      fs.writeFileSync(meta, JSON.stringify(cached));
    }
    if (cached && fs.existsSync(mp3)) {
      speech = probe(mp3);
      audio = `voice/${id}/${i}.mp3`;
      words = cached.heard?.length ? align(show, cached.heard, speech) : (() => { const e = estimate(show); const k = speech / e.dur; return e.words.map((w) => ({ w: w.w, s: (w.s - LEAD) * k + LEAD, e: (w.e - LEAD) * k + LEAD })); })();
    } else {
      const e = estimate(show);
      words = e.words;
      speech = e.dur;
    }
  }
  const secs = Math.max(sc.min ?? 0, sc.say ? LEAD + speech + TAIL : sc.hold ?? 2);
  const dur = Math.round(secs * FPS);
  scenes.push({ kind: sc.kind, from: cursor, dur, audio, lead: Math.round(LEAD * FPS), words, source: sc.source, credit: sc.credit, photo: sc.photo, data: sc.data ?? {} });
  cursor += dur;
}
const props = { id, total: cursor, scenes };
const propsFile = path.join(root, "data", "build", `${id}.props.json`);
fs.writeFileSync(propsFile, JSON.stringify(props));
console.log(`[build] ${id}: ${scenes.length} scenes, ${(cursor / FPS).toFixed(1)} s, ${useVoice || scenes.some((s) => s.audio) ? "real voice" : "placeholder timing"}`);

if (flag("no-render")) process.exit(0);
const rm = (cmd, a) => execFileSync("pnpm", ["exec", "remotion", cmd, "src/index.ts", "Video", ...a], { cwd: root, stdio: "inherit" });
const stillAt = Math.round((spec.still ?? 1.4) * FPS);
rm("still", [`out/${id}.png`, `--props=${propsFile}`, `--frame=${stillAt}`]);
if (!flag("still-only")) rm("render", [`out/${id}.mp4`, `--props=${propsFile}`, "--codec=h264", "--crf=18", "--pixel-format=yuv420p", "--audio-codec=aac"]);
console.log(`[done] out/${id}.mp4`);
