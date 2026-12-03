import type { Call } from "./server";

const STYLE = `
  body{font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#0f1720;color:#eef2f6}
  h1{font-size:22px;margin:0 0 4px} p.sub{color:#9aa7b4;margin:0 0 20px}
  button,a.btn{display:block;width:100%;padding:16px;border:0;border-radius:12px;font-size:18px;font-weight:600;
    background:#22c55e;color:#04210f;text-align:center;text-decoration:none;margin:10px 0;cursor:pointer}
  button.alt{background:#334155;color:#eef2f6}
  .line{padding:10px 12px;border-radius:10px;margin:8px 0;line-height:1.4}
  .agent{background:#1e293b} .owner{background:#14532d;margin-left:40px}
  form{display:flex;gap:8px;margin-top:12px} input{flex:1;padding:12px;border-radius:10px;border:0;font-size:16px}
  form button{width:auto;margin:0;padding:12px 16px;font-size:16px}
  #result{margin-top:16px;padding:14px;border-radius:12px;background:#052e16;white-space:pre-wrap;font-family:ui-monospace,monospace;font-size:14px}
  .muted{color:#9aa7b4;font-size:14px}
`;

const safeJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

export function phonePage(): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Owner phone</title><style>${STYLE}</style></head><body>
<h1>Owner phone</h1><p class="sub">Booking requests ring here. Our AI assistant asks; you answer by voice.</p>
<button id="arm" class="alt">Turn on the ringer</button>
<div id="list"><p class="muted">No calls right now.</p></div>
<script>
let armed=false, ctx;
document.getElementById('arm').onclick=()=>{ctx=new AudioContext();armed=true;document.getElementById('arm').textContent='Ringer on';};
function ring(){ if(!armed) return; const o=ctx.createOscillator(),g=ctx.createGain(); o.frequency.value=440; o.connect(g); g.connect(ctx.destination);
  g.gain.setValueAtTime(0.2,ctx.currentTime); g.gain.setValueAtTime(0,ctx.currentTime+0.4); o.start(); o.stop(ctx.currentTime+0.5); }
async function poll(){
  try{ const calls=await (await fetch('/calls')).json(); const list=document.getElementById('list');
    if(!calls.length){ list.innerHTML='<p class="muted">No calls right now.</p>'; return; }
    list.innerHTML=''; for(const c of calls){ const a=document.createElement('a'); a.className='btn'; a.href='/call/'+encodeURIComponent(c.id);
      a.textContent='Incoming call: '+c.door+' ('+c.what+'). Answer'; list.appendChild(a); }
    ring();
  }catch(e){}
}
setInterval(poll,2000); poll();
</script></body></html>`;
}

export function callPage(call: Call, opening: string[]): string {
  const data = { id: call.id, door: call.door.name, opening, done: call.status === "done", answer: call.answer ?? null };
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Call: ${call.door.name.replace(/[<>&"]/g, "")}</title><style>${STYLE}</style></head><body>
<h1 id="title"></h1><p class="sub">Call from the Findland booking assistant</p>
<button id="answer">Answer call</button>
<div id="lines"></div>
<form id="type"><input id="said" placeholder="Or type what you would say" autocomplete="off"><button>Say</button></form>
<p id="mic" class="muted"></p>
<div id="result" hidden></div>
<script>
const CALL=${safeJson(data)};
document.getElementById('title').textContent=CALL.door;
const linesEl=document.getElementById('lines'), micEl=document.getElementById('mic'), resultEl=document.getElementById('result');
const Rec=window.SpeechRecognition||window.webkitSpeechRecognition; let rec=null, finished=false, busy=false;
function show(who,text){ const d=document.createElement('div'); d.className='line '+who; d.textContent=(who==='agent'?'Assistant: ':'You: ')+text; linesEl.appendChild(d); }
function speak(text){ return new Promise(res=>{ const done=()=>{clearTimeout(t);res();}; const t=setTimeout(res,Math.max(1500,text.length*70));
  try{ const u=new SpeechSynthesisUtterance(text); u.lang='en-GB'; u.rate=1.05; u.onend=done; u.onerror=done; speechSynthesis.speak(u);}catch(e){done();} }); }
function showResult(a){ finished=true; resultEl.hidden=false; resultEl.dataset.kind=a.kind;
  resultEl.textContent='Answer sent to the booking:\\n'+JSON.stringify({kind:a.kind,otherTime:a.otherTime,readBy:a.readBy},null,2); micEl.textContent='Call ended.'; }
function listen(){ if(finished||!Rec){ if(!Rec) micEl.textContent='This browser cannot listen. Type your answer.'; return; }
  rec=new Rec(); rec.lang='en-US'; rec.interimResults=false; rec.maxAlternatives=1;
  rec.onresult=e=>{ const t=e.results[0][0].transcript; rec=null; reply(t); };
  rec.onerror=e=>{ micEl.textContent='Mic: '+e.error+'. You can type your answer.'; };
  rec.onend=()=>{ if(!finished&&!busy) micEl.textContent='Not listening. Type, or press Answer call to listen again.'; };
  micEl.textContent='Listening...'; try{ rec.start(); }catch(e){} }
async function reply(said){ if(finished||busy) return; busy=true; if(rec){try{rec.abort();}catch(e){} rec=null;}
  show('owner',said); micEl.textContent='Reading your answer...';
  const r=await (await fetch('/call/'+encodeURIComponent(CALL.id)+'/reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({said})})).json();
  busy=false; show('agent',r.say); if(r.done) showResult(r.answer); await speak(r.say); if(!r.done) listen(); }
document.getElementById('answer').onclick=async()=>{ if(finished) return;
  const btn=document.getElementById('answer'); if(btn.dataset.open){ listen(); return; } btn.dataset.open='1'; btn.textContent='Listen again'; btn.className='alt';
  await fetch('/call/'+encodeURIComponent(CALL.id)+'/open',{method:'POST'});
  for(const l of CALL.opening){ show('agent',l); await speak(l); } listen(); };
document.getElementById('type').onsubmit=e=>{ e.preventDefault(); const i=document.getElementById('said'); const v=i.value.trim(); if(v){ i.value=''; reply(v);} };
if(CALL.done&&CALL.answer){ showResult(CALL.answer); }
</script></body></html>`;
}
