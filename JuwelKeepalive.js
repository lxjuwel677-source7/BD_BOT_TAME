/**
 * Credit: 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
 *
 * JuwelKeepalive.js — Juwel.js-এর একদম প্রথম লাইনে শুধু এটা যোগ করুন:
 *
 *     require("./JuwelKeepalive");
 *
 * কাজ (সব অটো):
 *  - Render-এর PORT-এ ছোট health সার্ভার তোলে
 *  - বটের (Main.js) জন্য PORT এক ধাপ সরিয়ে দেয়, যাতে পোর্ট নিয়ে কনফ্লিক্ট না হয়
 *  - RENDER_EXTERNAL_URL থেকে নিজের লিংক নিয়ে প্রতি ৪ মিনিটে পিং করে
 *  - / বা /status পেজে আপটাইম কিপারের লাইভ আপটাইম দেখায় (JSON: /api/status)
 *  - /pair পেজে ব্রাউজার থেকেই ৮-অক্ষরের Pairing Code দেখায় (ঐচ্ছিক: env PAIR_KEY)
 */

if (!process.env.FORCE_COLOR) process.env.FORCE_COLOR = "3"; // Render/Railway লগে রঙিন টেক্সট দেখানোর জন্য
const https = require("https");
const http = require("http");

if (!global.__juwelKeepAlive) {
  global.__juwelKeepAlive = true;

  const PORT = Number(process.env.PORT) || 3000;
  const INTERVAL_MS = Number(process.env.KEEPALIVE_INTERVAL_MS) || 4 * 60 * 1000;
  const TARGET = (process.env.KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? "https://" + process.env.RAILWAY_PUBLIC_DOMAIN : "") || "").trim();

  // health সার্ভার: Render এই পোর্টই চেক করে
  // ── /pair : ব্রাউজারে ৮-অক্ষরের Pairing Code দেখানোর পেজ (লগ না খুলেই) ──
  //   ঐচ্ছিক সুরক্ষা: env PAIR_KEY সেট করলে লিংক হবে /pair?key=<PAIR_KEY>
  const fs = require("fs");
  const path = require("path");
  const PAIR_FILE = path.join(__dirname, ".pair-state.json");

  const readPair = () => {
    let st = { status: "starting" };
    try { st = JSON.parse(fs.readFileSync(PAIR_FILE, "utf8")) || st; } catch (_) {}
    if (st.status === "code" && st.expiresAt && st.expiresAt < Date.now()) st = { status: "waiting", number: st.number };
    const n = String(st.number || "");
    return {
      status: st.status || "starting",
      code: st.status === "code" ? st.code : null,
      expiresAt: st.status === "code" ? st.expiresAt : null,
      number: n.length > 6 ? n.slice(0, 5) + "****" + n.slice(-3) : n
    };
  };

  const PAIR_HTML = `<!doctype html><html lang="bn"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>WhatsApp Pairing</title><style>
:root{--bg:#f4f6f8;--fg:#14202b;--card:#fff;--mut:#5b6b78;--acc:#128c7e;--bad:#c0392b}
@media(prefers-color-scheme:dark){:root{--bg:#0e1419;--fg:#e8eef2;--card:#18222b;--mut:#8fa3b0;--acc:#25d366;--bad:#ff6b5e}}
body{margin:0;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Noto Sans Bengali",sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.c{background:var(--card);border-radius:16px;padding:24px;max-width:420px;width:100%;text-align:center;box-shadow:0 4px 24px rgba(0,0,0,.12)}
h1{font-size:18px;margin:0 0 4px}.m{color:var(--mut);font-size:14px}
#code{font-size:40px;letter-spacing:4px;font-weight:700;color:var(--acc);margin:18px 0 6px;font-variant-numeric:tabular-nums;word-break:break-all}
#st{font-size:16px;margin:14px 0}ol{text-align:left;color:var(--mut);font-size:14px;line-height:1.7;padding-left:20px;margin:16px 0 0}
.bad{color:var(--bad)}.ok{color:var(--acc)}</style></head><body><div class="c">
<h1>📱 WhatsApp লিংক কোড</h1><div class="m" id="num"></div>
<div id="code"></div><div id="st">লোড হচ্ছে…</div>
<ol><li>বট নাম্বারের WhatsApp খুলুন → <b>Linked devices</b></li><li><b>Link a device</b> → <b>Link with phone number instead</b></li><li>উপরের ৮-অক্ষরের কোডটা বসান</li></ol></div>
<script>
var q=location.search||"";var exp=0;
function fmt(c){return c&&c.indexOf("-")<0&&c.length===8?c.slice(0,4)+"-"+c.slice(4):(c||"")}
function tick(){var s=document.getElementById("st");if(!exp)return;var l=Math.max(0,Math.round((exp-Date.now())/1000));if(l>0){s.className="";s.textContent="⏳ মেয়াদ বাকি: "+Math.floor(l/60)+":"+("0"+l%60).slice(-2)}}
function load(){fetch("/pair.json"+q,{cache:"no-store"}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){
var c=document.getElementById("code"),s=document.getElementById("st");document.getElementById("num").textContent=d.number?"নাম্বার: +"+d.number:"";
exp=0;if(d.status==="code"){c.textContent=fmt(d.code);exp=d.expiresAt;tick()}
else if(d.status==="connected"){c.textContent="✅";s.className="ok";s.textContent="বট সংযুক্ত — আর কোড লাগবে না।"}
else if(d.status==="stopped"){c.textContent="⛔";s.className="bad";s.textContent="বট অফ করা হয়েছে (অফলাইন/অন্য রান সেশন নিয়েছে)। আবার চালাতে সার্ভিস Resume/Redeploy দিন।"}
else{c.textContent="…";s.className="";s.textContent=d.status==="waiting"?"নতুন কোড তৈরি হচ্ছে, কয়েক সেকেন্ড অপেক্ষা করুন…":"বট চালু হচ্ছে…"}
}).catch(function(){document.getElementById("st").className="bad";document.getElementById("st").textContent="এই লিংকে অনুমতি নেই বা সার্ভার সাড়া দিচ্ছে না।"})}
load();setInterval(load,3000);setInterval(tick,1000);
</script></body></html>`;

  const servePair = (req, res, url) => {
    const need = (process.env.PAIR_KEY || "").trim();
    if (need && url.searchParams.get("key") !== need) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Forbidden");
    }
    const h = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
    if (url.pathname === "/pair.json") {
      res.writeHead(200, { ...h, "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify(readPair()));
    }
    res.writeHead(200, { ...h, "Content-Type": "text/html; charset=utf-8" });
    res.end(PAIR_HTML);
  };

  // ---- স্ট্যাটাস UI: আপটাইম কিপারের সেভ করা ফাইল থেকে পড়ে ----
  const STATE_FILE = path.join(
    process.env.UPTIME_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.RENDER_DISK_PATH ||
      path.join(__dirname, "Script", "commands", "cache"),
    "uptime_state.json"
  );
  function readStatus() {
    const now = Date.now();
    let s = null;
    try { s = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")); } catch (_) {}
    const online = !!(s && now - Number(s.lastAlive) < 60 * 1000);
    return {
      online,
      startedAt: s ? Number(s.startedAt) || 0 : 0,
      lastAlive: s ? Number(s.lastAlive) || 0 : 0,
      restored: !!(s && s.restored),
      store: (s && s.store) || "-",
      now
    };
  }
  const STATUS_HTML = `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>MR JUWEL • Uptime</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;color:#fff;
font-family:system-ui,-apple-system,"Segoe UI",sans-serif;
background:radial-gradient(circle at top left,rgba(139,92,246,.35),transparent 35%),radial-gradient(circle at bottom right,rgba(59,130,246,.25),transparent 35%),linear-gradient(135deg,#0f0c29,#302b63,#24243e)}
.card{width:100%;max-width:420px;padding:26px;border-radius:26px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.08);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 25px 70px rgba(0,0,0,.35);text-align:center}
h1{font-size:15px;letter-spacing:2px;opacity:.85;margin-bottom:16px}
.badge{display:inline-flex;align-items:center;gap:8px;padding:7px 16px;border-radius:99px;font-size:13px;font-weight:700;background:rgba(255,255,255,.1)}
.dot{width:10px;height:10px;border-radius:50%;background:#888}
.on .dot{background:#22e07a;box-shadow:0 0 12px #22e07a;animation:p 1.6s infinite}
.off .dot{background:#ff4d6d;box-shadow:0 0 12px #ff4d6d}
@keyframes p{50%{opacity:.35}}
.time{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:22px 0}
.box{padding:14px 4px;border-radius:16px;background:rgba(0,0,0,.25)}
.num{font-size:28px;font-weight:800;font-family:ui-monospace,Menlo,Consolas,monospace}
.lbl{font-size:11px;opacity:.65;margin-top:4px}
.row{display:flex;justify-content:space-between;font-size:13px;padding:10px 4px;border-top:1px solid rgba(255,255,255,.1)}
.row span:first-child{opacity:.65}
.ft{margin-top:14px;font-size:11px;opacity:.5}
</style></head><body><div class="card">
<h1>⏱ UPTIME KEEPER</h1>
<div id="b" class="badge off"><i class="dot"></i><span id="bt">লোড হচ্ছে…</span></div>
<div class="time">
<div class="box"><div class="num" id="d">0</div><div class="lbl">দিন</div></div>
<div class="box"><div class="num" id="h">00</div><div class="lbl">ঘণ্টা</div></div>
<div class="box"><div class="num" id="m">00</div><div class="lbl">মিনিট</div></div>
<div class="box"><div class="num" id="s">00</div><div class="lbl">সেকেন্ড</div></div>
</div>
<div class="row"><span>চালু হয়েছে</span><span id="st">-</span></div>
<div class="row"><span>সেভ হচ্ছে</span><span id="sv">-</span></div>
<div class="row"><span>আগের আপটাইম</span><span id="rs">-</span></div>
<div class="ft">MR JUWEL</div></div>
<script>
var D={online:false,startedAt:0,now:Date.now()},off=0;
function p(n){return String(n).padStart(2,"0")}
function tick(){
 var up=D.online&&D.startedAt?Math.max(0,Math.floor((Date.now()+off-D.startedAt)/1000)):0;
 d.textContent=Math.floor(up/86400);h.textContent=p(Math.floor(up%86400/3600));
 m.textContent=p(Math.floor(up%3600/60));s.textContent=p(up%60);
}
function load(){fetch("/api/status",{cache:"no-store"}).then(function(r){return r.json()}).then(function(j){
 D=j;off=j.now-Date.now();
 b.className="badge "+(j.online?"on":"off");bt.textContent=j.online?"অনলাইন":"অফলাইন";
 st.textContent=j.startedAt?new Date(j.startedAt).toLocaleString("bn-BD"):"-";
 sv.textContent=j.store;rs.textContent=j.restored?"ধরে রাখা হয়েছে ✅":"নতুন শুরু";
}).catch(function(){b.className="badge off";bt.textContent="সংযোগ নেই"})}
load();setInterval(load,10000);setInterval(tick,1000);tick();
</script></body></html>`;


  // health সার্ভার: Render এই পোর্টই চেক করে (/ = আপটাইম পেজ, /pair = WhatsApp কোড)
  const server = http.createServer((req, res) => {
    let url;
    try { url = new URL(req.url, "http://localhost"); } catch (_) { url = { pathname: "/", searchParams: new URLSearchParams() }; }
    if (url.pathname === "/pair" || url.pathname === "/pair.json") return servePair(req, res, url);
    if (url.pathname === "/api/status") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify(readStatus()));
    }
    if (url.pathname === "/" || url.pathname === "/status") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(STATUS_HTML);
    }
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bot is alive");
  });
  server.on("error", (e) => console.log(`[KEEPALIVE] server error: ${e.message}`));
  server.listen(PORT, "0.0.0.0", () => console.log(`[KEEPALIVE] health সার্ভার চালু, পোর্ট ${PORT}`));

  // Main.js (child) যদি নিজের সার্ভার চালায়, সে যেন অন্য পোর্ট পায়
  process.env.KEEPALIVE_PORT = String(PORT);
  process.env.PORT = String(PORT + 1);

  function ping(url) {
    const lib = url.startsWith("https") ? https : http;
    const req = lib.get(url, { timeout: 20000, headers: { "User-Agent": "self-keepalive" } }, (res) => {
      res.resume();
      console.log(`[KEEPALIVE] ${new Date().toISOString()} -> ${url} (${res.statusCode})`);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (e) => console.log(`[KEEPALIVE] ping failed: ${e.message}`));
  }

  if (!TARGET) {
    console.log("[KEEPALIVE] RENDER_EXTERNAL_URL / RAILWAY_PUBLIC_DOMAIN নেই (লোকাল রান?), পিং বন্ধ।");
  } else {
    console.log(`[KEEPALIVE] চালু: ${TARGET} প্রতি ${Math.round(INTERVAL_MS / 60000)} মিনিটে পিং`);
    // বট "stopped" (অফ করা) হলে সেলফ-পিং বন্ধ — নইলে Render জেগেই থাকবে
    const isStopped = () => { try { return JSON.parse(fs.readFileSync(PAIR_FILE, "utf8")).status === "stopped"; } catch (_) { return false; } };
    const pingIfOn = () => { if (isStopped()) return console.log("[KEEPALIVE] বট অফ (stopped) — পিং বন্ধ"); ping(TARGET); };
    setTimeout(() => {
      pingIfOn();
      setInterval(pingIfOn, INTERVAL_MS);
    }, 30 * 1000);
  }
}
