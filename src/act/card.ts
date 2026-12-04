import type { BoatMachines } from "../../browser/boat/machines";
import { SESSION_KEY } from "@/act/session";
import { WARM_CDP_PORT } from "@/act/warm";
import type { FindCache } from "@/find/fast-find";
import { sharedStore } from "@/store/shared";

// "Card for tonight": the owner's own card, which lives on the signed in machine and nowhere else.
//  - A tiny page is served on that machine, on 127.0.0.1 only. The owner types the card into it, in the window of
//    the remote view. The page writes one file on that machine's disk (mode 600, folder mode 700).
//  - Nothing in this file reads, receives, passes on or logs a card. It starts the page, opens a tab in the
//    machine's Chrome, and asks the machine two yes or no questions: is a file there, and delete it.
//  - The helper that types it into a payment form runs on the machine too (browser/boat/act-remote.ts).
export const CARD_DIR = "/home/user/card";
export const CARD_FILE = `${CARD_DIR}/card.json`;
export const CARD_PORT = 8099;
const PAGE_URL = `http://127.0.0.1:${CARD_PORT}/`;

export const CARD_SERVER = String.raw`
import { chmodSync, existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
const DIR = ${JSON.stringify(CARD_DIR)};
const FILE = ${JSON.stringify(CARD_FILE)};
const PORT = ${CARD_PORT};
const TOKEN = randomBytes(18).toString("hex");
mkdirSync(DIR, { recursive: true, mode: 0o700 });
chmodSync(DIR, 0o700);
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><title>Card for tonight</title><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<style>body{font:20px system-ui,sans-serif;background:#0b0f17;color:#f3f4f1;margin:0;padding:36px}main{max-width:560px}h1{font-size:34px;margin:0 0 6px}p{color:#b9c2c7;line-height:1.45}label{display:block;margin:16px 0 4px;color:#cbd2ce}' +
  'input{width:100%;box-sizing:border-box;font:inherit;padding:12px 14px;border-radius:10px;border:1px solid #5c6970;background:#141b26;color:#fff}.row{display:flex;gap:14px}.row>div{flex:1}' +
  'button{font:inherit;font-weight:600;padding:14px 26px;margin:22px 12px 0 0;border-radius:12px;border:0;cursor:pointer}#save{background:#fff;color:#0b0f17}#del{background:#33202a;color:#f3c6d0}#msg{margin-top:18px;min-height:30px;font-weight:600}</style></head><body><main>' +
  '<h1>Card for tonight</h1><p>This page is on this machine only. What you type here is saved as one file on this machine\'s disk and goes nowhere else. Use a card that has no money on it.</p>' +
  '<form id="f" autocomplete="off"><label for="n">Card number</label><input id="n" inputmode="numeric" autocomplete="off" maxlength="23">' +
  '<div class="row"><div><label for="e">Expiry (MM/YY)</label><input id="e" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="MM/YY"></div><div><label for="c">Security code</label><input id="c" type="password" inputmode="numeric" autocomplete="off" maxlength="4"></div></div>' +
  '<label for="h">Name on card</label><input id="h" autocomplete="off" maxlength="60">' +
  '<button id="save" type="submit">Save</button><button id="del" type="button">Delete</button></form><div id="msg"></div>' +
  '<script>var T="' + TOKEN + '";var $=function(i){return document.getElementById(i)};' +
  'function say(t){$("msg").textContent=t}' +
  'function call(path,body){return fetch(path,{method:"POST",headers:{"content-type":"application/json","x-card-token":T},body:JSON.stringify(body||{})}).then(function(r){return r.json()})}' +
  'function show(s){say(s.saved?"A card is saved on this machine. Its number is not shown again.":"No card is saved.")}' +
  'fetch("/status").then(function(r){return r.json()}).then(show);' +
  '$("f").addEventListener("submit",function(ev){ev.preventDefault();call("/save",{number:$("n").value,expiry:$("e").value,cvc:$("c").value,name:$("h").value}).then(function(r){if(r.error){say(r.error)}else{$("n").value="";$("e").value="";$("c").value="";$("h").value="";show(r)}})});' +
  '$("del").addEventListener("click",function(){call("/delete").then(show)})' +
  '</script></main></body></html>';
const send = (res, code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" }); res.end(body); };
const json = (res, code, o) => send(res, code, "application/json", JSON.stringify(o));
createServer((req, res) => {
  try {
    const host = String(req.headers.host || "");
    if (host !== "127.0.0.1:" + PORT) return json(res, 403, { error: "no" });
    if (req.method === "GET" && req.url === "/") return send(res, 200, "text/html; charset=utf-8", PAGE);
    if (req.method === "GET" && req.url === "/status") return json(res, 200, { saved: existsSync(FILE) });
    if (req.method !== "POST") return json(res, 405, { error: "no" });
    if (req.headers["x-card-token"] !== TOKEN || req.headers.origin !== "http://127.0.0.1:" + PORT) return json(res, 403, { error: "no" });
    let raw = "";
    req.on("data", (d) => { raw += d; if (raw.length > 2000) req.destroy(); });
    req.on("end", () => {
      try {
        if (req.url === "/delete") { if (existsSync(FILE)) unlinkSync(FILE); return json(res, 200, { saved: false }); }
        if (req.url !== "/save") return json(res, 404, { error: "no" });
        const b = JSON.parse(raw || "{}");
        const number = String(b.number || "").replace(/[ -]/g, "");
        const expiry = String(b.expiry || "").trim();
        const cvc = String(b.cvc || "").trim();
        const name = String(b.name || "").trim();
        if (!/^\d{12,19}$/.test(number)) return json(res, 200, { error: "The card number is not 12 to 19 digits." });
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) return json(res, 200, { error: "The expiry must look like 08/29." });
        if (!/^\d{3,4}$/.test(cvc)) return json(res, 200, { error: "The security code is 3 or 4 digits." });
        if (name.length < 2) return json(res, 200, { error: "Type the name on the card." });
        const tmp = FILE + ".tmp";
        writeFileSync(tmp, JSON.stringify({ number, expiry, cvc, name }), { mode: 0o600 });
        chmodSync(tmp, 0o600);
        renameSync(tmp, FILE);
        return json(res, 200, { saved: true });
      } catch { return json(res, 200, { error: "That did not save." }); }
    });
  } catch { try { json(res, 500, { error: "no" }); } catch {} }
}).listen(PORT, "127.0.0.1");
`;

const sessionMachine = async (cache: FindCache): Promise<string> => {
  const raw = await cache.getCached(SESSION_KEY).catch(() => null);
  const saved = raw ? (JSON.parse(raw) as { machineId?: string }) : null;
  if (!saved?.machineId) throw new Error("No signed in browser is open. Start one first.");
  return saved.machineId;
};

/** Is a card file on the machine? Yes or no. Nothing else about it ever leaves the machine. */
export async function cardSaved(machines: BoatMachines, cache: FindCache = sharedStore): Promise<boolean | null> {
  try {
    const id = await sessionMachine(cache);
    if ((await machines.stateOf(id)) !== "ready") return null;
    const r = await machines.run(id, `test -f ${CARD_FILE} && echo yes || echo no`, { timeoutSeconds: 10 });
    return r.stdout.trim() === "yes";
  } catch {
    return null;
  }
}

/** Starts the page on the machine (if it is not up) and opens it in a tab of the machine's Chrome, in front. */
export async function openCardPage(machines: BoatMachines, cache: FindCache = sharedStore): Promise<void> {
  const id = await sessionMachine(cache);
  if ((await machines.stateOf(id)) !== "ready") throw new Error("The browser is stopped. Open it again first.");
  const up = await machines.run(id, `curl -sf ${PAGE_URL}status >/dev/null && echo up || echo down`, { timeoutSeconds: 10 });
  if (up.stdout.trim() !== "up") {
    await machines.writeFile(id, `${CARD_DIR}/server.mjs`, CARD_SERVER).catch(async () => {
      await machines.run(id, `mkdir -p ${CARD_DIR} && chmod 700 ${CARD_DIR}`, { timeoutSeconds: 10 });
      await machines.writeFile(id, `${CARD_DIR}/server.mjs`, CARD_SERVER);
    });
    await machines.run(id, `chmod 700 ${CARD_DIR}`, { timeoutSeconds: 10 });
    await machines.runDetached(id, `cd ${CARD_DIR} && node server.mjs`);
    const ok = await machines.run(id, `for i in $(seq 1 40); do curl -sf ${PAGE_URL}status >/dev/null && exit 0; sleep 0.25; done; exit 1`, { timeoutSeconds: 20 });
    if (ok.exitCode !== 0) throw new Error("The card page did not start on the machine.");
  }
  // A new tab in the owner's Chrome, brought to the front. Only the address of the page is sent.
  await machines.run(
    id,
    `curl -sf -X PUT "http://127.0.0.1:${WARM_CDP_PORT}/json/new?${PAGE_URL}" | grep -o '"id": *"[^"]*"' | head -1 | cut -d'"' -f4 | xargs -r -I{} curl -sf http://127.0.0.1:${WARM_CDP_PORT}/json/activate/{} >/dev/null; true`,
    { timeoutSeconds: 15 },
  );
}

/** Deletes the card file and stops the page. */
export async function deleteCard(machines: BoatMachines, cache: FindCache = sharedStore): Promise<void> {
  const id = await sessionMachine(cache);
  if ((await machines.stateOf(id)) !== "ready") return;
  await machines.run(id, `rm -f ${CARD_FILE} ${CARD_FILE}.tmp`, { timeoutSeconds: 10 });
}
