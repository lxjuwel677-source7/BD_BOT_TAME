const fs = require("fs");
const os = require("os");
const path = require("path");
const https = require("https");

module.exports.config = {
  name: "upt",
  version: "11.0.0",
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "System Status Image (Uptime, RAM, Memory, Ping, Disk + Auto Hosting)",
  commandCategory: "system",
  usages: "upt / up",
  cooldowns: 5
};

// npm i canvas
let createCanvas, loadImage;
try {
  ({ createCanvas, loadImage } = require("canvas"));
} catch (e) {
  createCanvas = null;
  console.log("[upt] canvas লোড হয়নি:", e.message);
}

// ================== ব্যাকগ্রাউন্ড ছবির লিঙ্ক ==================
// ছবি বদলাতে চাইলে শুধু এই লিঙ্কটা বদলান।
const BG_URL = "https://i.imgur.com/AtketDV.jpeg";

const CACHE_DIR = path.join(__dirname, "cache");
const BG_CACHE_FILE = path.join(CACHE_DIR, "upt_bg_cached.jpg");

// ছবি একবার নামানোর পর মেমোরিতে রাখা হয়, তাই প্রতিবার ডাউনলোড হবে না
let bgBufferCache = null;

function downloadBuffer(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    if (redirects < 0) return reject(new Error("অনেকবার redirect হয়েছে"));
    const req = https.get(
      url,
      { headers: { "User-Agent": "Mozilla/5.0" }, timeout: 15000 },
      res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const next = new URL(res.headers.location, url).toString();
          return resolve(downloadBuffer(next, redirects - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error("ছবি ডাউনলোড হয়নি, HTTP " + res.statusCode));
        }
        const chunks = [];
        res.on("data", c => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
        res.on("error", reject);
      }
    );
    req.on("timeout", () => req.destroy(new Error("ডাউনলোড টাইমআউট")));
    req.on("error", reject);
  });
}

// লোকাল ফাইল (ব্যাকআপ হিসেবে): upt_bg.png
function findLocalBg() {
  const dirs = [CACHE_DIR, __dirname];
  for (const d of dirs) {
    try {
      const f = fs.readdirSync(d).find(n => /^upt[_\- ]?bg.*\.png$/i.test(n));
      if (f) return path.join(d, f);
    } catch (e) {}
  }
  return null;
}

// ছবির বাফার আনে: মেমোরি -> ডিস্ক ক্যাশ -> ইমগুর লিঙ্ক -> লোকাল PNG
async function getBgImage() {
  if (bgBufferCache) return loadImage(bgBufferCache);

  // ডিস্ক ক্যাশ
  try {
    if (fs.existsSync(BG_CACHE_FILE)) {
      const buf = fs.readFileSync(BG_CACHE_FILE);
      if (buf.length > 1000) {
        const img = await loadImage(buf);
        bgBufferCache = buf;
        return img;
      }
    }
  } catch (e) {
    log("ক্যাশ ছবি পড়া যায়নি, আবার নামানো হচ্ছে:", e.message);
  }

  // ইমগুর থেকে ডাউনলোড
  if (BG_URL) {
    try {
      const buf = await downloadBuffer(BG_URL);
      const img = await loadImage(buf); // ছবি ঠিক না হলে এখানেই error দেবে
      bgBufferCache = buf;
      try {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        fs.writeFileSync(BG_CACHE_FILE, buf);
      } catch (e) {}
      return img;
    } catch (e) {
      log("ইমগুর থেকে ছবি আনা যায়নি:", e.message);
    }
  }

  // শেষ ভরসা: লোকাল PNG
  const local = findLocalBg();
  if (local) return loadImage(local);

  throw new Error("ব্যাকগ্রাউন্ড ছবি পাওয়া যায়নি। ইন্টারনেট/লিঙ্ক চেক করুন: " + BG_URL);
}

// ফাঁকা টেমপ্লেট (সংখ্যা ছাড়া) ব্যবহার করলে false রাখুন।
// যদি আগে থেকে নমুনা লেখা (0d 0h 9m 2s, 26% ...) থাকা ছবি ব্যবহার করেন, তাহলে true করে দিন।
const COVER_SAMPLE = false;

// চাইলে হোস্টিং এর নাম নিজে সেট করতে পারেন (যেমন "RAILWAY"). ফাঁকা রাখলে অটো ধরবে।
const FORCE_HOST = "";

const COUNT_FILE = path.join(CACHE_DIR, "totalCommands.json");

function log(...a) {
  try { console.log("[upt]", ...a); } catch (e) {}
}

function loadCount() {
  try {
    return JSON.parse(fs.readFileSync(COUNT_FILE, "utf8")).total || 0;
  } catch (e) {
    return 0;
  }
}

function saveCount() {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(COUNT_FILE, JSON.stringify({ total: global.totalCommands }));
  } catch (e) {}
}

if (typeof global.totalCommands !== "number") global.totalCommands = loadCount();

function addCount() {
  global.totalCommands++;
  saveCount();
}

// ---------- হোস্টিং অটো ডিটেক্ট ----------
function detectHost() {
  if (FORCE_HOST) return String(FORCE_HOST).toUpperCase();
  const e = process.env;

  if (e.RAILWAY_ENVIRONMENT || e.RAILWAY_ENVIRONMENT_NAME || e.RAILWAY_PROJECT_ID ||
      e.RAILWAY_SERVICE_ID || e.RAILWAY_STATIC_URL || e.RAILWAY_PUBLIC_DOMAIN) return "RAILWAY";
  if (e.RENDER || e.RENDER_SERVICE_ID || e.RENDER_EXTERNAL_URL) return "RENDER";
  if (e.KOYEB_APP_NAME || e.KOYEB_SERVICE_NAME) return "KOYEB";
  if (e.FLY_APP_NAME) return "FLY.IO";
  if (e.DYNO) return "HEROKU";
  if (e.VERCEL) return "VERCEL";
  if (e.REPL_ID || e.REPL_SLUG || e.REPLIT_DB_URL) return "REPLIT";
  if (e.PROJECT_DOMAIN && e.PROJECT_NAME) return "GLITCH";
  if (e.CODESPACES) return "CODESPACES";
  if (e.GITHUB_ACTIONS) return "GITHUB ACTIONS";
  if (e.P_SERVER_UUID) return "PTERODACTYL";
  if ((e.PREFIX || "").includes("com.termux")) return "TERMUX";

  if (process.platform === "win32") return "WINDOWS PC";
  if (process.platform === "darwin") return "MAC";
  return "VPS";
}

// ---------- সিস্টেম তথ্য ----------
function getMemory() {
  const total = os.totalmem();
  let free = os.freemem();
  try {
    const m = fs.readFileSync("/proc/meminfo", "utf8").match(/MemAvailable:\s+(\d+)\s*kB/);
    if (m) free = Number(m[1]) * 1024;
  } catch (e) {}
  const used = total - free;
  return { total, used, percent: (used / total) * 100 };
}

function getDisk() {
  try {
    const root = path.parse(process.cwd()).root || "/";
    const s = fs.statfsSync(root);
    const total = s.blocks * s.bsize;
    const free = s.bavail * s.bsize;
    if (!total) return null;
    return ((total - free) / total) * 100;
  } catch (e) {
    return null;
  }
}

function getPing(event) {
  return new Promise(resolve => {
    const start = Date.now();
    let done = false;
    let hard = null;
    const finish = v => { if (!done) { done = true; if (hard) clearTimeout(hard); resolve(v); } };
    hard = setTimeout(() => finish(null), 3500);
    try {
      const req = https.request(
        { method: "HEAD", host: "www.facebook.com", path: "/", timeout: 3000 },
        res => { res.resume(); finish(Date.now() - start); }
      );
      req.on("timeout", () => { req.destroy(); finish(null); });
      req.on("error", () => finish(null));
      req.end();
    } catch (e) {
      finish(null);
    }
  }).then(v => {
    if (v !== null) return v;
    const t = Number(event && event.timestamp);
    if (t) return Math.max(0, Date.now() - t);
    return null;
  });
}

function gb(bytes) {
  return (bytes / 1024 / 1024 / 1024).toFixed(2);
}

// ---------- ছবি আঁকা ----------
const FONT = "Arial, Helvetica, sans-serif";
let K = 1; // ছবির স্কেল (ছবির প্রস্থ / 1536)

function fitMetrics(ctx, text, style, size, maxW, minScale) {
  let s = size;
  let sx = 1;
  while (s > 10) {
    ctx.font = `${style} ${s}px ${FONT}`;
    const w = ctx.measureText(text).width;
    sx = Math.min(1, maxW / w);
    if (sx >= minScale) break;
    s -= 1;
  }
  return { s, sx };
}

// o: { align, style, size, maxW, minScale, top, bottom, glow }
function drawText(ctx, text, x, y, o) {
  const { s, sx } = fitMetrics(ctx, text, o.style, o.size, o.maxW, o.minScale || 0.75);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, 1);
  ctx.font = `${o.style} ${s}px ${FONT}`;
  ctx.textAlign = o.align || "left";
  ctx.textBaseline = "alphabetic";
  const grad = ctx.createLinearGradient(0, -s * 0.78, 0, 0);
  grad.addColorStop(0, o.top);
  grad.addColorStop(1, o.bottom);
  ctx.shadowColor = o.glow;
  ctx.shadowBlur = 10;
  ctx.fillStyle = grad;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// নমুনা লেখা ঢাকে: প্রতিটা লাইনে বাঁ আর ডান পাশের পিক্সেলের রং মিলিয়ে ভরে (প্যাচ দেখা যায় না)
function cover(ctx, x, y, w, h) {
  if (!COVER_SAMPLE) return;
  try {
    const lx = Math.max(0, Math.round((x - 3) * K));
    const rx = Math.round((x + w + 2) * K);
    const py = Math.round(y * K);
    const ph = Math.max(1, Math.round(h * K));
    const L = ctx.getImageData(lx, py, 1, ph).data;
    const R = ctx.getImageData(rx, py, 1, ph).data;
    for (let i = 0; i < ph; i++) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, `rgb(${L[i * 4]},${L[i * 4 + 1]},${L[i * 4 + 2]})`);
      g.addColorStop(1, `rgb(${R[i * 4]},${R[i * 4 + 1]},${R[i * 4 + 2]})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y + i / K, w, 1 / K + 0.5);
    }
  } catch (e) {}
}

// প্রগ্রেস বার: পুরোনো বার ঢেকে নতুন বার আঁকে
function drawBar(ctx, x, y, w, h, pct, c1, c2) {
  cover(ctx, x - 4, y - 4, w + 8, h + 8);
  const p = pct === null ? 0 : Math.max(0, Math.min(100, pct)) / 100;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = "rgba(5,10,30,0.9)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = c1;
  ctx.globalAlpha = 0.65;
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (p > 0) {
    const fw = Math.max(h - 6, p * (w - 6));
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.shadowColor = c1;
    ctx.shadowBlur = 8;
    ctx.fillStyle = g;
    roundRectPath(ctx, x + 3, y + 3, fw, h - 6, (h - 6) / 2);
    ctx.fill();
  }
  ctx.restore();
}

async function render(data) {
  const bg = await getBgImage();
  const canvas = createCanvas(bg.width, bg.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bg, 0, 0);

  // টেমপ্লেট ১৫৩৬x১০২৪ ধরে সব পজিশন। সরে গেলে শুধু নিচের সংখ্যা বদলান।
  K = bg.width / 1536;
  ctx.save();
  ctx.scale(K, K);

  // ---------- হোস্টিং নাম (RAILWAY / RENDER ...) ----------
  cover(ctx, 1108, 324, 350, 82);
  drawText(ctx, data.host, 1282, 396, {
    align: "center", style: "italic bold", size: 78, maxW: 335, minScale: 0.55,
    top: "#ffffff", bottom: "#d9ceff", glow: "#b455ff"
  });

  // ---------- ওপরের চার বক্স ----------
  cover(ctx, 135, 580, 340, 72);
  drawText(ctx, data.uptime, 305, 636, {
    align: "center", style: "italic bold", size: 56, maxW: 320, minScale: 0.6,
    top: "#f3ffe6", bottom: "#6dff3a", glow: "#39ff14"
  });

  cover(ctx, 585, 574, 150, 84);
  drawText(ctx, String(data.days), 660, 650, {
    align: "center", style: "italic bold", size: 92, maxW: 130, minScale: 0.5,
    top: "#ffd6fb", bottom: "#c86bff", glow: "#d34bff"
  });

  cover(ctx, 885, 574, 150, 84);
  drawText(ctx, String(data.hours), 960, 650, {
    align: "center", style: "italic bold", size: 92, maxW: 130, minScale: 0.5,
    top: "#d6f3ff", bottom: "#3fb6ff", glow: "#2bb7ff"
  });

  cover(ctx, 1170, 574, 255, 84);
  drawText(ctx, String(data.minutes), 1298, 650, {
    align: "center", style: "italic bold", size: 92, maxW: 200, minScale: 0.5,
    top: "#fff7a8", bottom: "#ffc400", glow: "#ffb300"
  });

  // ---------- নিচের প্যানেল ----------
  // RAM
  cover(ctx, 214, 806, 190, 78);
  drawText(ctx, `${Math.round(data.ram)}%`, 226, 878, {
    style: "italic bold", size: 62, maxW: 165, minScale: 0.7,
    top: "#d6ffb8", bottom: "#4dff1f", glow: "#39ff14"
  });
  drawBar(ctx, 100, 887, 283, 26, data.ram, "#5dff2a", "#b8ff8a");

  // MEMORY
  cover(ctx, 540, 810, 275, 54);
  drawText(ctx, `${data.memUsed} GB / ${data.memTotal} GB`, 548, 859, {
    style: "italic bold", size: 38, maxW: 262, minScale: 0.6,
    top: "#b8fbff", bottom: "#19d9ff", glow: "#19e6ff"
  });
  drawBar(ctx, 458, 886, 337, 24, data.memPercent, "#19d9ff", "#8ef2ff");

  // PING (৩০০ms = ফুল বার)
  cover(ctx, 944, 806, 205, 78);
  drawText(ctx, data.ping === null ? "N/A" : `${data.ping}ms`, 948, 872, {
    style: "italic bold", size: 72, maxW: 192, minScale: 0.6,
    top: "#fff27a", bottom: "#ffb800", glow: "#ffc400"
  });
  drawBar(ctx, 860, 886, 277, 26, data.ping === null ? 0 : Math.min(100, data.ping / 3), "#ffd400", "#fff27a");

  // DISK
  cover(ctx, 1320, 806, 150, 78);
  drawText(ctx, data.disk === null ? "N/A" : `${Math.round(data.disk)}%`, 1327, 875, {
    style: "italic bold", size: 72, maxW: 140, minScale: 0.6,
    top: "#ffd1fa", bottom: "#d94bff", glow: "#ff3fd8"
  });
  drawBar(ctx, 1203, 888, 232, 24, data.disk, "#ff3fd8", "#ff9af0");

  ctx.restore();
  return canvas.toBuffer("image/png");
}

// ---------- Event (কমান্ড কাউন্ট + up/upt দুটোই চলবে) ----------
module.exports.handleEvent = async function ({ api, event }) {
  if (!event.body) return;

  try {
    if (event.senderID === api.getCurrentUserID()) return;
  } catch (e) {}

  const body = event.body.trim();
  if (!body) return;

  let prefix = (global.config && global.config.PREFIX) || "";
  try {
    const td = global.data && global.data.threadData && global.data.threadData.get(String(event.threadID));
    if (td && td.PREFIX) prefix = td.PREFIX;
  } catch (e) {}

  const text = (prefix && body.startsWith(prefix))
    ? body.slice(prefix.length).trim()
    : body;

  const cmdName = text.split(/\s+/)[0].toLowerCase();
  if (!cmdName) return;

  // "up" আর "upt" দুটোই চলবে (prefix থাকুক বা না থাকুক)
  if (cmdName === "up" || cmdName === "upt") {
    if (text.toLowerCase() !== cmdName) return;
    addCount();
    log(cmdName, "ধরা পড়েছে, চালানো হচ্ছে");
    return module.exports.run({ api, event });
  }

  const commands = (global.client && global.client.commands) || (global.GoatBot && global.GoatBot.commands);
  if (!commands) return;

  if (commands.has(cmdName)) {
    addCount();
  }
};

// ---------- Run ----------
const handled = new Set();

module.exports.run = async function ({ api, event }) {
  // একই মেসেজে বট আর handleEvent দুটোই চালালে ছবি দুইবার যাবে না
  const key = event.messageID || `${event.threadID}_${Date.now()}`;
  if (handled.has(key)) return;
  handled.add(key);
  setTimeout(() => handled.delete(key), 60000);

  try {
    log("run শুরু, thread:", event.threadID);
    if (!createCanvas) {
      return api.sendMessage(
        "canvas প্যাকেজ ইনস্টল নেই। টার্মিনালে লিখুন: npm i canvas",
        event.threadID,
        undefined,
        event.messageID
      );
    }

    const total = Math.floor(process.uptime());
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const uptime = `${days}d ${hours}h ${minutes}m ${seconds}s`;

    const ping = await getPing(event);
    const mem = getMemory();
    const disk = getDisk();
    const host = detectHost();

    const buffer = await render({
      host,
      days,
      hours,
      minutes,
      uptime,
      ram: mem.percent,
      memPercent: mem.percent,
      memUsed: gb(mem.used),
      memTotal: gb(mem.total),
      disk,
      ping
    });

    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const imgPath = path.join(CACHE_DIR, `upt_${event.threadID}_${Date.now()}.png`);
    fs.writeFileSync(imgPath, buffer);

    return api.sendMessage(
      { body: "", attachment: fs.createReadStream(imgPath) },
      event.threadID,
      err => {
        try { fs.unlinkSync(imgPath); } catch (e) {}
        if (err) {
          log("sendMessage error:", err);
          api.sendMessage(
            "ছবি পাঠাতে সমস্যা হয়েছে: " + (err.errorDescription || err.message || JSON.stringify(err)),
            event.threadID
          );
        }
      },
      event.messageID
    );
  } catch (error) {
    console.error("UPT Error:", error);
    return api.sendMessage(
      "UPT notice error: " + error.message,
      event.threadID,
      undefined,
      event.messageID
    );
  }
};
