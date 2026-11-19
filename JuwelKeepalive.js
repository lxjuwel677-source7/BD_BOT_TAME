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
 *  - /pair পেজে ব্রাউজার থেকেই ৮-অক্ষরের Pairing Code দেখায় (ঐচ্ছিক: env PAIR_KEY)
 */

const https = require("https");
const http = require("http");

if (!global.__juwelKeepAlive) {
  global.__juwelKeepAlive = true;

  const PORT = Number(process.env.PORT) || 3000;
  const INTERVAL_MS = Number(process.env.KEEPALIVE_INTERVAL_MS) || 4 * 60 * 1000;
  const TARGET = (process.env.KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL || "").trim();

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

  const server = http.createServer((req, res) => {
    let url;
    try { url = new URL(req.url, "http://localhost"); } catch (_) { url = { pathname: "/", searchParams: new URLSearchParams() }; }
    if (url.pathname === "/pair" || url.pathname === "/pair.json") return servePair(req, res, url);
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
    console.log("[KEEPALIVE] RENDER_EXTERNAL_URL নেই (লোকাল রান?), পিং বন্ধ।");
  } else {
    console.log(`[KEEPALIVE] চালু: ${TARGET} প্রতি ${Math.round(INTERVAL_MS / 60000)} মিনিটে পিং`);
    setTimeout(() => {
      ping(TARGET);
      setInterval(() => ping(TARGET), INTERVAL_MS);
    }, 30 * 1000);
  }
}
