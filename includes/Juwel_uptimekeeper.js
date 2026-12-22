// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/Juwel_uptimekeeper.js — রিডিপ্লয়/কোড এডিটে আপটাইম ধরে রাখে
//
//  • প্রতি ১৫ সেকেন্ডে "এখনও বেঁচে আছি" (lastAlive) সময় সেভ করে
//  • বট নতুন করে চালু হলে আগের আপটাইম চলতে থাকে — মেন প্রজেক্ট/ইভেন্ট/কমান্ড যেখানেই কোড
//    অ্যাড/এডিট/ডিলিট করে রিডিপ্লয় বা রিস্টার্ট হোক (হোস্টের SIGTERM/SIGKILL/মেমোরি রিস্টার্ট)
//  • আপটাইম নতুন করে শুরু হয় শুধু: কমান্ডে বন্ধ/রিস্টার্ট (process.exit), Ctrl+C,
//    ফেসবুক আইডি লগআউট/লক (লগইন ফেইল), অথবা UPTIME_GRACE_MIN (ডিফল্ট ২৪ ঘণ্টা) পেরিয়ে গেলে
//  • process.uptime() এখান থেকেই হিসাব হয়, তাই uptime/up2/upt/menu/info সব ঠিক দেখাবে
//
// কোথায় সেভ হয় (অগ্রাধিকার):
//   ১) UPTIME_DIR                       — নিজে ফোল্ডার ঠিক করলে
//   ২) RAILWAY_VOLUME_MOUNT_PATH        — Railway Volume যোগ করলে অটো সেট হয়
//   ৩) RENDER_DISK_PATH                 — Render Disk
//   ৪) UPSTASH_REDIS_REST_URL + _TOKEN  — ফ্রি Redis (Volume ছাড়া রিডিপ্লয়েও টিকে থাকে)
//   ৫) Telegram বটের description (অটো) — JUWEL_ALERT-এর TG_TOKEN থাকলেই সময় সেভ হয়;
//        চ্যাটে কোনো মেসেজ/নোটিফিকেশন যায় না; Volume ছাড়াই রিডিপ্লয়ে টিকে থাকে
//   ৬) Script/commands/cache            — শুধু একই কন্টেইনারে রিস্টার্টে টিকে (রিডিপ্লয়ে না)
//
// ENV: UPTIME_GRACE_MIN (ডিফল্ট 1440 = ২৪ ঘণ্টা)
// ══════════════════════════════════════════════
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const CREDIT = "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐";
const CREDIT_HASH = "8f74924e81a157abaf089d90717e48a4949617a7379d20a2df567cb0ab0dad81";
const sha = (s) => crypto.createHash("sha256").update(String(s == null ? "" : s).normalize("NFC")).digest("hex");

// ক্রেডিট ঠিক আছে কিনা: কনস্ট্যান্টের হ্যাশ মিলতে হবে + ফাইলের হেডারেও ক্রেডিট থাকতে হবে
function creditOk() {
  try {
    if (sha(CREDIT) !== CREDIT_HASH) return false;
    const src = fs.readFileSync(__filename, "utf8");
    return src.split(CREDIT).length - 1 >= 2;
  } catch (_) { return false; }
}

if (global.__uptimeKeeper) {
  module.exports = global.__uptimeKeeper;
} else if (!creditOk()) {
  // ক্রেডিট বদলানো হয়েছে → আপটাইম ধরে রাখা বন্ধ (বট ক্র্যাশ করবে না, শুধু এই ফিচার কাজ করবে না)
  console.error("[UPTIME] ⛔ ক্রেডিট পরিবর্তন করা হয়েছে, তাই Uptime Keeper বন্ধ। আসল ক্রেডিট ফিরিয়ে দিন।");
  const _t = Date.now();
  module.exports = global.__uptimeKeeper = {
    getStartedAt: () => _t,
    getUptimeSec: () => (Date.now() - _t) / 1000,
    reset: () => {},
    wasRestored: () => false
  };
} else {
  const os = require("os");
  // আগে ৫ মিনিট ছিল — রিডিপ্লয়ে বিল্ড/ইনস্টলেই ৫ মিনিট পেরিয়ে যেত, তাই আপটাইম হারাত। এখন ডিফল্ট ২৪ ঘণ্টা।
  const GRACE_MS = (Number(process.env.UPTIME_GRACE_MIN) > 0 ? Number(process.env.UPTIME_GRACE_MIN) : 1440) * 60 * 1000;
  const BEAT_MS = 15 * 1000;
  const REMOTE_BEAT_MS = (process.env.UPTIME_TG_BEAT_SEC > 0 ? Number(process.env.UPTIME_TG_BEAT_SEC) : 120) * 1000;

  const VOLUME_DIR = process.env.UPTIME_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.RENDER_DISK_PATH || "";
  const DIR = VOLUME_DIR || path.join(__dirname, "..", "Script", "commands", "cache");
  const FILE = path.join(DIR, "uptime_state.json");
  // ব্যাকআপ কপি (প্রজেক্ট ফোল্ডারের বাইরে) — ফাইল এডিট/ফোল্ডার রিফ্রেশে মুছে গেলেও টিকে থাকবে
  const ALL_FILES = [FILE];
  try { ALL_FILES.push(path.join(os.tmpdir(), "juwel_uptime", "uptime_state.json")); } catch (_) {}
  try { const h = os.homedir(); if (h) ALL_FILES.push(path.join(h, ".juwel_uptime", "uptime_state.json")); } catch (_) {}

  const REDIS_URL = (process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
  const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || "";
  const REDIS_KEY = "bot:uptime_state";
  const useRedis = !!(REDIS_URL && REDIS_TOKEN);

  // ---- Telegram (অটো): env অথবা config.json -> JUWEL_ALERT ----
  let TG_TOKEN = process.env.JUWEL_TG_TOKEN || "", TG_CHAT = process.env.JUWEL_TG_CHAT || "";
  if (!TG_TOKEN || !TG_CHAT) {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "config.json"), "utf8")).JUWEL_ALERT || {};
      TG_TOKEN = TG_TOKEN || String(c.TG_TOKEN || "").trim();
      TG_CHAT = TG_CHAT || String(c.TG_CHAT || "").trim();
    } catch (_) {}
  }
  const useTg = !useRedis && !!TG_TOKEN && String(process.env.UPTIME_TG || "").toLowerCase() !== "off";
  const useRemote = useRedis || useTg;

  const BOOT_AT = Date.now();
  let startedAt = BOOT_AT;
  let restored = false;
  let stopped = false;      // কমান্ড/Ctrl+C/নিজে থেকে বন্ধ → পরের বার নতুন আপটাইম
  let loginLost = false;    // ফেসবুক লগআউট/লক ধরা পড়েছে → পরের বার নতুন আপটাইম
  let hostStop = false;     // হোস্টের SIGTERM (রিডিপ্লয়/স্লিপ) → আপটাইম ধরে রাখা হবে
  let remoteReady = !useRemote;
  let lastRemoteBeat = 0;

  const isFresh = (s) => {
    if (!s || s.stopped || s.loginLost) return false;
    const now = Date.now();
    const a = Number(s.startedAt), b = Number(s.lastAlive);
    return a > 0 && b > 0 && a <= now + 60000 && now - b <= GRACE_MS;
  };

  // ---- সিঙ্ক: সব লোকাল কপি থেকে সবচেয়ে নতুনটা পড়া ----
  function readLocalBest() {
    let best = null;
    for (const f of ALL_FILES) {
      try {
        const s = JSON.parse(fs.readFileSync(f, "utf8"));
        if (s && Number(s.lastAlive) > 0 && (!best || Number(s.lastAlive) > Number(best.lastAlive))) best = s;
      } catch (_) {}
    }
    return best;
  }
  const localBest = readLocalBest();
  if (isFresh(localBest)) { startedAt = Number(localBest.startedAt); restored = true; }

  function snapshot() { return JSON.stringify({ startedAt, lastAlive: Date.now(), stopped, loginLost }); }

  function writeLocal() {
    const data = JSON.stringify({ startedAt, lastAlive: Date.now(), stopped, loginLost, restored, store: useRedis ? "Redis" : useTg ? "Telegram" : VOLUME_DIR ? "Volume" : "Local" });
    for (const f of ALL_FILES) {
      try {
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, data);
      } catch (_) {}
    }
  }

  function redis(cmd) {
    const axios = require("axios");
    return axios.post(REDIS_URL, cmd, {
      headers: { Authorization: "Bearer " + REDIS_TOKEN },
      timeout: 8000
    }).then((r) => r.data && r.data.result);
  }

  // ---- Telegram স্টোর: চ্যাটে কোনো মেসেজ যায় না, নোটিফিকেশনও না ----
  // সময়টা বটের নিজের "description" ফিল্ডে সেভ হয় (setMyDescription / getMyDescription)
  const TG_TAG = "JWUP|";
  const DEPLOY_ID = String(process.env.RAILWAY_SERVICE_ID || process.env.RENDER_SERVICE_ID || process.env.RAILWAY_PROJECT_ID || "x").slice(0, 12);
  let tgBusy = false;
  function tgApi(method, body) {
    const axios = require("axios");
    return axios.post("https://api.telegram.org/bot" + TG_TOKEN + "/" + method, body || {}, { timeout: 8000 })
      .then((r) => r.data && r.data.result);
  }
  async function tgGet() {
    const r = await tgApi("getMyDescription");
    const t = r && r.description;
    if (typeof t !== "string" || t.indexOf(TG_TAG) === -1) return null;
    const o = JSON.parse(t.slice(t.indexOf(TG_TAG) + TG_TAG.length));
    return o && o.id === DEPLOY_ID ? JSON.stringify(o) : null; // অন্য ডিপ্লয়ের ডাটা নেব না
  }
  async function tgSet(str) {
    if (tgBusy) return;
    tgBusy = true;
    try {
      const o = JSON.parse(str); o.id = DEPLOY_ID;
      await tgApi("setMyDescription", { description: "⏱ 𝚄𝙿𝚃𝙸𝙼𝙴 𝙺𝙴𝙴𝙿𝙴𝚁\n" + TG_TAG + JSON.stringify(o) });
    } finally { tgBusy = false; }
  }

  function remoteGet() { return useRedis ? redis(["GET", REDIS_KEY]) : tgGet(); }

  // Promise ফেরত দেয়, যাতে বন্ধের আগে শেষ অবস্থা পাঠিয়ে নেওয়া যায়
  function writeRemote(force) {
    if (!useRemote || !remoteReady) return Promise.resolve();
    lastRemoteBeat = Date.now();
    if (force) tgBusy = false;
    try {
      return Promise.resolve(useRedis ? redis(["SET", REDIS_KEY, snapshot()]) : tgSet(snapshot())).catch(() => {});
    } catch (_) { return Promise.resolve(); }
  }

  // ---- রিমোট থেকে পড়া (অ্যাসিঙ্ক) ----
  // পড়তে ব্যর্থ হলে রিমোটে নতুন আপটাইম লিখে দেওয়া হয় না (আগে এখানেই আপটাইম মুছে যেত)।
  // লোকাল থেকে আগেই ফেরত পেয়ে থাকলে সেটাই রিমোটে লেখা হয়; না পেলে ১৫ সেকেন্ড পর পর আবার চেষ্টা।
  function applyRemote(s) {
    if (!s || !(Number(s.lastAlive) > 0)) return;
    const localLast = localBest ? Number(localBest.lastAlive) : 0;
    if (Number(s.lastAlive) < localLast) return; // লোকাল কপি বেশি নতুন
    if (isFresh(s)) {
      if (!restored || Number(s.startedAt) < startedAt) { startedAt = Number(s.startedAt); restored = true; }
    } else if (s.stopped || s.loginLost) {
      startedAt = BOOT_AT; restored = false; // শেষবার ইচ্ছাকৃত বন্ধ/লগআউট ছিল → নতুন আপটাইম
    }
  }
  function loadRemote(attempt) {
    remoteGet().then((v) => {
      try { applyRemote(v ? JSON.parse(v) : null); } catch (_) {}
      remoteReady = true;
      writeLocal();
      writeRemote();
    }).catch((e) => {
      console.log("[UPTIME] রিমোট পড়া যায়নি (" + attempt + "): " + (e && e.message));
      if (restored || attempt >= 60) { remoteReady = true; writeLocal(); writeRemote(); return; }
      setTimeout(() => loadRemote(attempt + 1), 15000).unref();
    });
  }
  if (useRemote) loadRemote(1);

  function beat() {
    writeLocal();
    if (useRemote && Date.now() - lastRemoteBeat >= REMOTE_BEAT_MS) writeRemote();
  }

  function reset(ts) {
    startedAt = ts || Date.now();
    stopped = false; loginLost = false; restored = false;
    beat();
    if (useRemote) { lastRemoteBeat = 0; writeRemote(); }
  }

  // ---- ইচ্ছাকৃত বন্ধ/লগআউট চিহ্নিত করা ----
  function markStopped(reason) {
    if (stopped) return Promise.resolve();
    stopped = true;
    writeLocal();
    console.log("[UPTIME] বন্ধ চিহ্নিত: " + reason + " → পরের বার নতুন আপটাইম");
    return Promise.race([writeRemote(true), new Promise((r) => setTimeout(r, 2500))]);
  }

  writeLocal();
  setInterval(beat, BEAT_MS).unref();
  process.on("exit", () => { try { writeLocal(); } catch (_) {} });

  // হোস্ট রিডিপ্লয়/স্লিপে SIGTERM/SIGHUP পাঠায় → আপটাইম রাখব। Ctrl+C/SIGQUIT = ম্যানুয়াল বন্ধ → নতুন আপটাইম।
  const origExit = process.exit.bind(process);
  ["SIGTERM", "SIGHUP", "SIGINT", "SIGQUIT"].forEach((sig) => {
    try {
      process.on(sig, () => {
        if (sig === "SIGTERM" || sig === "SIGHUP") { hostStop = true; writeLocal(); }
        else { markStopped(sig + " (ম্যানুয়াল বন্ধ)"); }
        // অন্য কোনো হ্যান্ডলার না থাকলে আমরা নিজেই বন্ধ করি (লিসেনার বসালে ডিফল্ট বন্ধ হওয়া আটকে যায়)
        if (process.listenerCount(sig) <= 1) setTimeout(() => origExit(0), 400);
      });
    } catch (_) {}
  });

  // কমান্ড (restart/offbot/config/settings/menu) যখন process.exit() ডাকে → ইচ্ছাকৃত বন্ধ → নতুন আপটাইম।
  // হোস্টের SIGTERM-এর পর ডাকা হলে, কিংবা মেমোরি-গার্ডের অটো রিস্টার্ট (কোড 75) হলে → আপটাইম থাকবে।
  process.exit = function (code) {
    const c = code === undefined ? (process.exitCode || 0) : code;
    if (hostStop || c === 75) return origExit(c);
    let done = false;
    const go = () => { if (done) return; done = true; origExit(c); };
    markStopped("process.exit(" + c + ")").then(go, go);
    setTimeout(go, 3000);
  };

  // লগইন ব্যর্থ হওয়ার পর কিছু চালু না থাকলে Node নিজেই থামে → এটাও বন্ধ
  process.on("beforeExit", () => { if (!hostStop) markStopped("বট নিজে থেকেই থেমে গেছে"); });

  // ফেসবুক লগআউট/আইডি লক: লগে স্পষ্ট ফেইল লেখা এলে চিহ্নিত করি; আবার ঠিক হলে চিহ্ন মুছে যায়
  const LOST_RE = [/FATAL: Session invalid or restricted/i, /Fresh login failed \[FATAL\]/i, /Login failed \[FATAL\]/i];
  const OK_RE = [/recovered after \d+ attempt/i, /traffic resumed/i, /session established/i];
  ["log", "warn", "error"].forEach((m) => {
    const orig = console[m];
    console[m] = function () {
      try {
        const line = Array.prototype.map.call(arguments, (a) => (typeof a === "string" ? a : "")).join(" ").replace(/\x1b\[[0-9;]*m/g, "");
        if (line && line.length < 1500 && line.indexOf("[UPTIME]") === -1) {
          if (!loginLost && LOST_RE.some((r) => r.test(line))) { loginLost = true; writeLocal(); }
          else if (loginLost && OK_RE.some((r) => r.test(line))) { loginLost = false; writeLocal(); }
        }
      } catch (_) {}
      return orig.apply(console, arguments);
    };
  });

  // process.uptime() এখন থেকে এই হিসাবে চলবে
  process.uptime = () => (Date.now() - startedAt) / 1000;
  process.__powerUptimePatched = true;

  const persistent = !!VOLUME_DIR || useRemote;
  const ago = () => Math.round((Date.now() - startedAt) / 1000);
  console.log(
    "[UPTIME] " + (restored ? "আগের আপটাইম ধরে রাখা হয়েছে (" + ago() + "s)" : "নতুন আপটাইম শুরু") +
    " | সেভ: " + (useRedis ? "Redis" : useTg ? "Telegram" : DIR) +
    (persistent ? "" : " | ⚠️ রিডিপ্লয়ে টিকবে না — config.json-এ JUWEL_ALERT (TG) দিন")
  );

  // Railway-তে Volume না থাকলে লগে সহজ ধাপ দেখানো (ইউজাররা যাতে নিজেরাই ঠিক করতে পারে)
  if (!persistent && (process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID)) {
    console.log(
      "\n[UPTIME] ⚠️ Volume যোগ করা নেই, তাই গিটহাবে কোড এডিট করলে আপটাইম নতুন করে শুরু হবে।\n" +
      "[UPTIME] ঠিক করার সহজ উপায় (একবারই করতে হবে):\n" +
      "[UPTIME]   1) Railway প্রজেক্ট পেজের নিচের ডানের বেগুনি বোতাম চাপুন\n" +
      "[UPTIME]   2) সার্চ বক্সে এই লেখাটা বসিয়ে Enter/Go চাপুন:\n" +
      "[UPTIME]        Attach a volume to my service with mount path /data\n" +
      "[UPTIME]   3) Railway নিজে রিডিপ্লয় দেবে। এরপর লগে \"সেভ: /data\" দেখা যাবে।\n"
    );
  }

  module.exports = global.__uptimeKeeper = {
    getStartedAt: () => startedAt,
    getUptimeSec: () => (Date.now() - startedAt) / 1000,
    reset,
    markStopped,
    wasRestored: () => restored
  };
}
