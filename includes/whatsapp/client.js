// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/client.js
//
// হোয়াটসঅ্যাপ সংযোগ: Pairing Code লগইন, অটো-রিকানেক্ট, ইভেন্ট ফরোয়ার্ড।
// (শুধু বট নাম্বার বসিয়ে লগের কোড WhatsApp-এ দিলেই চালু।)
//
// ⚠️ "already linked" ফিক্স (2026-12-21) — আগের সমস্যা:
//   কোড চাইলেই Baileys creds.json-এ নাম্বার বসিয়ে সেভ করে ফেলে (registered=false অবস্থায়)।
//   বট বন্ধ/লগআউট/নাম্বার বদলের পর ওই অর্ধেক-লিংক বা পুরনো নাম্বারের সেশনটাই আবার ব্যবহার
//   হতো, তাই নতুন কোড বসালে WhatsApp বলত "already linked"।
//   এখন: প্রতিটা নতুন কোডের আগে মরা/অর্ধেক-লিংক/অন্য নাম্বারের সেশন লোকাল + Redis দুই
//   জায়গা থেকেই মুছে সম্পূর্ণ নতুন পরিচয়ে কোড চাওয়া হয়।
// ══════════════════════════════════════════════
"use strict";

const fs = require("fs");
const S = require("./state");
const credit = require("./credit");
const server = require("./localServer");
const lifecycle = require("./lifecycle");
const store = require("./sessionstore");
const { createApi } = require("./api");
const logger = require("../../utils/log");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let started = null;

function banner(lines) {
  const w = Math.max(...lines.map((l) => l.length)) + 4;
  const bar = "═".repeat(w);
  console.log("\n╔" + bar + "╗");
  for (const l of lines) console.log("║  " + l.padEnd(w - 2) + "║");
  console.log("╚" + bar + "╝\n");
}

const PINK = "\x1b[38;5;213m";
const RST = "\x1b[0m";
const PAIR_TTL_MS = 120 * 1000; // একটা কোডের সময় ২ মিনিট

function pairBanner(code, expiresAt, number) {
  const left = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  const at = new Date(expiresAt).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour12: false });
  const c = (n, s) => `\x1b[1m\x1b[38;5;${n}m${s}${RST}`;
  const bar = "─".repeat(34);
  const L = (s) => PINK + "│ " + RST + s;
  console.log("");
  console.log(PINK + "╭" + bar + RST);
  console.log(L(c(46, "এই ৮টা সংখ্যা বসান")));
  console.log(L(c(226, code)));
  console.log(L(c(51, "কোড গেছে : +" + number)));
  console.log(L(c(208, "সময়    : ২ মিনিট (শেষ " + at + ")")));
  console.log(L(c(21, "Credit  : " + credit.CREDIT)));
  console.log(PINK + "╰" + bar + RST);
  console.log("");
}

function expiredBanner(code) {
  const RED = "\x1b[1m\x1b[38;5;196m";
  const bar = "─".repeat(34);
  console.log("");
  console.log(RED + "╭" + bar + RST);
  console.log(RED + "│ ✖ কোড EXPIRED: " + code + RST);
  console.log(RED + "│ এই কোড আর কাজ করবে না — নতুন কোড আসছে..." + RST);
  console.log(RED + "╰" + bar + RST);
  console.log("");
}

// ওয়েব পেজে (/pair) কোড দেখানোর জন্য বর্তমান অবস্থা ফাইলে রাখা (সেশনের কোনো তথ্য নয়, শুধু ৮-অক্ষরের কোড)
const PAIR_STATE_FILE = require("path").join(__dirname, "..", "..", ".pair-state.json");
function writePairState(o) {
  try { fs.writeFileSync(PAIR_STATE_FILE, JSON.stringify({ ...o, updatedAt: Date.now() })); } catch (_) {}
}

function mergeAdmins(admins) {
  if (!global.config) return;
  for (const key of ["ADMINBOT", "DEVELOPER"]) {
    const cur = Array.isArray(global.config[key]) ? global.config[key].map(String) : [];
    // config.json-এর পুরনো ডামি আইডি (1111.., 2222..) বাদ
    const clean = cur.filter((x) => !/^(\d)\1{7,}$/.test(x));
    global.config[key] = [...new Set([...admins, ...clean])];
  }
}

async function start() {
  if (started) return started;
  started = (async () => {
    const check = credit.verify();
    if (!check.ok) {
      banner([
        "CREDIT MISMATCH — SYSTEM DISABLED",
        "ক্রেডিট বদলানো/মুছে ফেলা হয়েছে: " + check.bad.join(", "),
        "Original Credit: " + credit.CREDIT
      ]);
      throw new Error("Credit mismatch: " + check.bad.join(", "));
    }

    const cfg = S.waConfig();
    await store.restore(cfg.sessionDir, cfg.botNumber); // Redis থাকলে আগের সেশন ফিরিয়ে আনে (রিডিপ্লয়েও কোড লাগে না)
    S.init(cfg.sessionDir);
    store.startSync();
    mergeAdmins(cfg.admins);
    writePairState({ status: "starting", number: cfg.botNumber });
    if ((process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID || process.env.RENDER) &&
        !process.env.RAILWAY_VOLUME_MOUNT_PATH && !process.env.WA_SESSION_DIR && !store.isEnabled()) {
      logger("⚠️ সেশন ফোল্ডার স্থায়ী ডিস্কে নেই — হোস্ট রিস্টার্ট/রিডিপ্লয় দিলে সেশন মুছে গিয়ে বট বন্ধ হবে ও নতুন Pairing Code লাগবে। দিনের পর দিন চালাতে Railway Volume (বা Render Disk) যোগ করুন — README দেখুন।", "warn");
    }

    // Baileys 7 ESM — dynamic import দিয়ে লোড (CommonJS থেকেও চলবে)
    const baileys = await import("@whiskeysockets/baileys");
    const {
      default: makeWASocket,
      useMultiFileAuthState,
      makeCacheableSignalKeyStore,
      fetchLatestBaileysVersion,
      fetchLatestWaWebVersion,
      Browsers,
      DisconnectReason
    } = baileys;

    // WhatsApp Web-এর সর্বশেষ version নেওয়া — পুরনো version দিয়ে connect করলে
    // WhatsApp লিংক নেয় না ("Couldn't link device")। fetch ব্যর্থ হলে পুরনো
    // bundled version-এ ফিরে যাওয়া যাবে না, শেষ ভালো version-টাই ধরে রাখতে হবে।
    let lastGoodVersion = null;
    async function pickWaVersion() {
      for (const fetchIt of [fetchLatestWaWebVersion, fetchLatestBaileysVersion]) {
        if (typeof fetchIt !== "function") continue;
        try {
          const r = await fetchIt();
          if (r && r.isLatest && Array.isArray(r.version)) {
            lastGoodVersion = r.version;
            return r.version;
          }
        } catch (_) {}
      }
      return lastGoodVersion; // null হলে Baileys নিজের default নেবে
    }
    const pino = require("pino");
    const wlog = pino({ level: cfg.logLevel });

    let sock = null;
    let ready = false;
    let stopped = false;
    let attempts = 0;
    let failStreak = 0; // লিংক না হওয়া পরপর ব্যর্থতা
    let everReady = false;
    let waiters = [];
    let pairTimer = null;
    let lastCode = null;
    let logoutStrikes = 0;   // পরপর 401 (লগআউট সিগন্যাল) — প্রথমবার সেশন না মুছে আবার চেষ্টা
    let replacedStrikes = 0; // পরপর 440 (একই সেশন অন্যত্র চালু)
    let connecting = false;
    let unpairedSince = 0;  // কখন থেকে কোড দেখাচ্ছে কিন্তু কেউ লিংক করেনি (০ = নয়)
    let offlineSince = 0;   // WhatsApp কখন থেকে অফলাইন (০ = অনলাইন/এখনো লিংক হয়নি)
    let restrictedStrikes = 0; // পরপর 403 — অপেক্ষা ধীরে ধীরে বাড়বে
    let pairAttempts = 0;      // এই রানে কয়টা কোড দেওয়া হলো (বেশি হলে কোড দেওয়া ধীর হবে)
    let connectingSince = 0;   // কখন থেকে connect চলছে (আটকে গেলে watchdog ধরবে)
    let notifiedOnce = false;  // অ্যাডমিনকে চালু হওয়ার নোটিফাই গেছে কিনা

    // হোস্টের রান বন্ধ করার আগে সকেট ভদ্রভাবে বন্ধ (সেশন ফাইল থাকে, লগআউট হয় না)
    const lcHooks = {
      number: cfg.botNumber,
      closeSocket: () => {
        stopped = true;
        ready = false;
        clearPair();
        const s = sock;
        sock = null;
        try { if (s) { s.ev.removeAllListeners(); s.end(undefined); } } catch (_) {}
        return store.flush().then(() => store.stop()).catch(() => {});
      }
    };

    const rt = {
      getSock: () => sock,
      isReady: () => ready,
      config: () => S.waConfig(),
      waitReady(ms) {
        if (ready && sock) return Promise.resolve();
        // এখনো একবারও সংযুক্ত হয়নি (কোড বসানোর অপেক্ষা) — অপেক্ষা না করে সাথে সাথে ফেল, যাতে লগ ভরে না যায়
        if (!everReady) return Promise.reject(new Error("WhatsApp লিংক হয়নি (Pairing Code বসান)"));
        return new Promise((resolve, reject) => {
          const t = setTimeout(() => {
            waiters = waiters.filter((w) => w !== entry);
            reject(new Error("WhatsApp সংযুক্ত নেই"));
          }, ms || 30000);
          const entry = { resolve: () => { clearTimeout(t); resolve(); } };
          waiters.push(entry);
        });
      },
      async doLogout() {
        stopped = true;
        try { if (sock) await sock.logout(); } catch (_) {}
        try { fs.rmSync(cfg.sessionDir, { recursive: true, force: true }); } catch (_) {}
        try { await store.wipe(); } catch (_) {} // Redis থেকেও মোছো, নইলে পরের রানে মরা সেশন ফিরে আসবে
        logger("Logged out. Session deleted.", "[ WHATSAPP ]");
        setTimeout(() => process.exit(0), 500);
      }
    };

    // হোস্ট (Render/Railway) SIGTERM দিলে সকেট সাথে সাথে ছাড়ি, যাতে নতুন রান ঢুকলে পুরনোটা আর সেশন ধরে না থাকে
    for (const sig of ["SIGTERM", "SIGINT"]) {
      process.on(sig, () => { try { stopped = true; if (sock) sock.end(undefined); } catch (_) {} store.flush().catch(() => {}); });
    }

    // ১) বট অফ হওয়ার পর WA_OFFLINE_SHUTDOWN_MIN মিনিটে ফিরে না এলে রান বন্ধ
    // ২) কখনো লিংক না হওয়া রান PAIR_WAIT_SHUTDOWN_MIN মিনিট পর বন্ধ — নইলে ভুলে যাওয়া পুরনো রান
    //    চিরকাল নতুন কোড চেয়ে বেড়ায়, আর WhatsApp একসাথে একটাই কোড বৈধ রাখে (অন্য রানের কোড বাতিল হয়ে "Couldn't link device")
    {
      const c = lifecycle.config();
      const offMs = c.offlineMin * 60000, pairMs = c.pairWaitMin * 60000;
      if (offMs > 0 || pairMs > 0) {
        const t = setInterval(() => {
          if (stopped) return;
          const now = Date.now();
          let why = "";
          if (offMs > 0 && offlineSince && now - offlineSince >= offMs) why = `WhatsApp ${c.offlineMin} মিনিট ধরে অফলাইন — বট ফিরে আসেনি, তাই রান বন্ধ করা হচ্ছে`;
          else if (pairMs > 0 && unpairedSince && !everReady && now - unpairedSince >= pairMs) why = `${c.pairWaitMin} মিনিটেও কেউ কোড বসায়নি (লিংক হয়নি) — অন্য রানের কোড নষ্ট না করতে এই রান বন্ধ করা হচ্ছে`;
          if (why) lifecycle.stopRun(why, lcHooks).catch((e) => logger("stopRun error: " + (e && e.message), "error"));
        }, Math.min(15000, Math.max(500, Math.min(offMs || 1e9, pairMs || 1e9) / 4)));
        if (t.unref) t.unref();
      }
    }

    // ── Watchdog: দিনের পর দিন চলার জন্য ──
    // সকেট আটকে গেলে (connect শেষ হচ্ছে না / ready দেখাচ্ছে কিন্তু সংযোগ মরে গেছে)
    // নিজে নিজে নতুন করে connect করে — হাতে রিস্টার্ট দেওয়া লাগে না।
    {
      const t = setInterval(() => {
        if (stopped) return;
        const now = Date.now();
        if (connecting && connectingSince && now - connectingSince > 3 * 60000) {
          logger("[WATCHDOG] connect ৩ মিনিট ধরে আটকে আছে — জোর করে নতুন করে চেষ্টা করা হচ্ছে।", "warn");
          connecting = false;
          connect().catch((e) => logger("watchdog reconnect error: " + e.message, "error"));
          return;
        }
        const wsState = sock && sock.ws && sock.ws.readyState;
        if (ready && (wsState === 2 || wsState === 3) && offlineSince === 0) {
          // ready বলছে কিন্তু WebSocket বন্ধ — অফলাইন হিসেবে ধরে রিকানেক্ট করো
          logger("[WATCHDOG] সংযোগ মরে গেছে কিন্তু ready দেখাচ্ছিল — রিকানেক্ট করা হচ্ছে।", "warn");
          ready = false;
          offlineSince = now;
          connect().catch((e) => logger("watchdog reconnect error: " + e.message, "error"));
        }
      }, 60000);
      if (t.unref) t.unref();
    }

    // ── অ্যাডমিন নোটিফাই: বট চালু হলেই অ্যাডমিনের ইনবক্সে খবর ──
    async function notifyAdmins(me, pn, offlineMs) {
      try {
        const c = S.waConfig();
        if (!c.notifyAdmins || !c.admins.length) return;
        await sleep(5000); // সংযোগ স্থির হতে একটু সময়
        if (me !== sock || !ready) return;
        let groups = null;
        try {
          const all = await Promise.race([
            me.groupFetchAllParticipating(),
            sleep(30000).then(() => { throw new Error("timeout"); })
          ]);
          groups = all ? Object.keys(all).length : 0;
        } catch (_) {}
        const host = process.env.RENDER || process.env.RENDER_SERVICE_ID ? "Render"
          : (process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID) ? "Railway" : "Local/অন্যান্য";
        const persistent = store.isEnabled() || !!process.env.RAILWAY_VOLUME_MOUNT_PATH || !!process.env.WA_SESSION_DIR;
        const cmdCount = global.client && global.client.commands ? global.client.commands.size : null;
        const when = new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka", hour12: true });
        const lines = [
          offlineMs >= 30 * 60000 ? "✅ *বট আবার চালু হয়েছে!*" : "✅ *বট চালু হয়েছে!*",
          "",
          `🤖 বট নাম্বার: +${pn}`,
          `👥 গ্রুপ: ${groups === null ? "জানা যায়নি" : groups + " টি গ্রুপে অ্যাড আছে"}`,
          cmdCount !== null ? `⚙️ কমান্ড: ${cmdCount} টি` : null,
          `🖥 হোস্ট: ${host}`,
          `⏰ সময়: ${when} (বাংলাদেশ)`,
          persistent
            ? "🔑 সেশন: স্থায়ী জায়গায় সেভ আছে — রিডিপ্লয়েও আবার কোড লাগবে না।"
            : "⚠️ সেশন স্থায়ী জায়গায় নেই — হোস্ট রিডিপ্লয়/রিস্টার্ট দিলে আবার কোড বসাতে হতে পারে। (বন্ধ না করলে চলতেই থাকবে।)",
          "",
          `Credit: ${credit.CREDIT}`
        ].filter(Boolean);
        const text = lines.join("\n");
        for (const admin of c.admins) {
          try {
            await me.sendMessage(admin + "@s.whatsapp.net", { text });
            logger(`[NOTIFY] অ্যাডমিনকে (+${admin}) চালু হওয়ার নোটিফাই পাঠানো হয়েছে।`, "[ WHATSAPP ]");
          } catch (e) {
            logger(`[NOTIFY] অ্যাডমিনকে (+${admin}) নোটিফাই পাঠানো যায়নি: ` + (e && e.message), "warn");
          }
          await sleep(1000);
        }
      } catch (e) {
        logger("[NOTIFY] নোটিফাই ত্রুটি: " + (e && e.message), "warn");
      }
    }

    const { api, mapper, emit, invalidateGroup } = createApi(rt);
    await server.start(() => sock);

    S.setResolver(async (lidJid) => {
      const lm = sock && sock.signalRepository && sock.signalRepository.lidMapping;
      if (lm && typeof lm.getPNForLID === "function") {
        try { return await lm.getPNForLID(lidJid); } catch (_) {}
        try { return await lm.getPNForLID(lidJid.split("@")[0]); } catch (_) {}
      }
      return null;
    });

    const clearPair = () => { if (pairTimer) { clearTimeout(pairTimer); pairTimer = null; } };

    // ডিস্কে থাকা creds.json পড়ে বোঝা: লিংক শেষ হয়েছে কিনা, আর কোন নাম্বারের সেশন
    function readCredsInfo() {
      try {
        const c = JSON.parse(fs.readFileSync(require("path").join(cfg.sessionDir, "creds.json"), "utf8"));
        const meId = c && c.me && c.me.id ? String(c.me.id) : "";
        return {
          exists: true,
          registered: !!(c && c.registered),
          meNumber: meId.split("@")[0].split(":")[0].replace(/\D/g, "")
        };
      } catch (_) {
        return { exists: false, registered: false, meNumber: "" };
      }
    }

    // মরা সেশন লোকাল + Redis দুই জায়গা থেকে মুছে ফেলা (নতুন কোডের জন্য নতুন পরিচয়)
    async function wipeSession(why) {
      clearPair();
      try { fs.rmSync(cfg.sessionDir, { recursive: true, force: true }); } catch (_) {}
      try { logger("[WA-SESSION] " + why + " — পুরনো সেশন মুছে নতুন Pairing Code নেওয়া হবে।", "warn"); } catch (_) {}
      try { S.init(cfg.sessionDir); } catch (_) {}
      try { await store.wipe(); } catch (_) {}
      writePairState({ status: "waiting", number: cfg.botNumber });
    }

    // একসাথে দুটো সকেট একই সেশনে ঢুকলে WhatsApp ডিভাইসটাই লগআউট করে দিতে পারে — তাই একবারে একটাই connect
    async function connect() {
      if (stopped || connecting) return;
      connecting = true;
      connectingSince = Date.now();
      try { await connectInner(); } finally { connecting = false; connectingSince = 0; }
    }

    async function connectInner() {
      if (stopped) return;
      // ── "already linked" ফিক্সের মূল অংশ ──
      // নতুন সকেট খোলার আগে সেশন যাচাই:
      //  • অন্য নাম্বারের সেশন (নাম্বার বদলেছেন) → মোছো
      //  • অর্ধেক-লিংক সেশন (আগেরবার কোড চাওয়া হয়েছিল, লিংক শেষ হয়নি / বট বন্ধ হয়ে গিয়েছিল) → মোছো
      // শুধু পুরোপুরি লিংক হওয়া (registered) একই নাম্বারের সেশনই আবার ব্যবহার হবে।
      {
        const info = readCredsInfo();
        if (info.exists && info.meNumber && info.meNumber !== cfg.botNumber) {
          await wipeSession(`সেশনটা অন্য নাম্বারের (+${info.meNumber}), এখন বট নাম্বার +${cfg.botNumber}`);
        } else if (info.exists && info.meNumber && !info.registered) {
          await wipeSession("আগেরবারের অর্ধেক-লিংক হওয়া সেশন রয়ে গেছে");
        }
      }
      const { state, saveCreds } = await useMultiFileAuthState(cfg.sessionDir);
      const version = await pickWaVersion();
      if (version) logger("[WA] WhatsApp Web version: " + version.join("."), "[ WHATSAPP ]");

      // নতুন সকেট খোলার আগেই পুরনোটা পুরোপুরি বন্ধ
      const old = sock;
      if (old) {
        sock = null; ready = false;
        try { old.ev.removeAllListeners(); old.end(undefined); } catch (_) {}
        await sleep(1500);
      }
      sock = makeWASocket({
        ...(version ? { version } : {}),
        logger: wlog,
        auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, wlog) },
        browser: Browsers.ubuntu("Chrome"),
        markOnlineOnConnect: false,
        syncFullHistory: false,
        generateHighQualityLinkPreview: false,
        keepAliveIntervalMs: 25000,
        connectTimeoutMs: 60000,
        qrTimeout: 180000, // কোড বসানোর জন্য ৩ মিনিট — আগের ডিফল্টে সকেট আগেই বন্ধ হয়ে কোড মরে যেত
        getMessage: async (key) => {
          const e = key && S.getMsg(key.id);
          return e ? e.message : undefined;
        }
      });
      const me = sock;
      if (!me.authState.creds.registered && !everReady && !unpairedSince) unpairedSince = Date.now();
      let pairRequested = false;

      let flushedRegistered = false;
      me.ev.on("creds.update", () => {
        Promise.resolve(saveCreds()).then(() => {
          // লিংক শেষ হওয়ার সাথে সাথে সেশন Redis-এ তুলে দাও (হোস্ট হঠাৎ বন্ধ হলেও টিকে থাকবে)
          if (!flushedRegistered && me.authState.creds.registered) {
            flushedRegistered = true;
            store.flush().catch(() => {});
          }
        }).catch((e) => logger("creds সেভ ত্রুটি: " + (e && e.message), "error"));
      });

      me.ev.on("connection.update", async (u) => {
        if (me !== sock) return;
        const { connection, lastDisconnect, qr } = u;

        // কোড শুধু qr ইভেন্ট এলে চাইতে হয় (সকেট তৈরি হওয়ার পরপরই/"connecting"-এ চাইলে
        // WhatsApp অনেক সময় কোড দিলেও লিংক নেয় না)। এক সকেটে একবারই কোড চাওয়া হবে —
        // বারবার চাইলে আগের কোড বাতিল হয়ে যায়।
        if (qr && !me.authState.creds.registered && !pairRequested) {
          if (cfg.usePairingCode && cfg.botNumber) {
            pairRequested = true;
            await sleep(1500);
            if (me !== sock || me.authState.creds.registered) return;
            try {
              const code = await me.requestPairingCode(cfg.botNumber);
              lastCode = String(code).replace(/(.{4})(.+)/, "$1-$2");
              const expiresAt = Date.now() + PAIR_TTL_MS;
              pairBanner(lastCode, expiresAt, cfg.botNumber);
              writePairState({ status: "code", code: lastCode, expiresAt, number: cfg.botNumber });
              clearPair();
              // রিফ্রেশ/রিপ্রিন্ট নেই: একটা কোড = একবার দেখানো; ২ মিনিট পর লাল EXPIRED, তারপর নতুন কোড
              pairAttempts++;
              pairTimer = setTimeout(() => {
                pairTimer = null;
                if (me !== sock || me.authState.creds.registered) return;
                expiredBanner(lastCode);
                writePairState({ status: "waiting", number: cfg.botNumber });
                // অনেকবার কোড দেওয়ার পরও লিংক না হলে ধীরে কোড দাও —
                // ঘনঘন কোড চাইলে WhatsApp কিছুক্ষণ লিংক আটকে দেয়।
                const extraWait = pairAttempts > 5 ? Math.min(5 * 60000, (pairAttempts - 5) * 60000) : 0;
                if (extraWait) logger(`অনেকবার কোড দেওয়া হয়েছে — WhatsApp যেন লিংক না আটকায়, ${Math.round(extraWait / 60000)} মিনিট পর নতুন কোড আসবে।`, "warn");
                setTimeout(() => {
                  if (me === sock && !me.authState.creds.registered) {
                    connect().catch((e) => logger("reconnect error: " + e.message, "error"));
                  }
                }, extraWait);
              }, PAIR_TTL_MS);
            } catch (e) {
              // ব্যর্থ হলে একই সকেটে বারবার কোড চেয়ো না (WhatsApp লিংক আটকে দেয়) —
              // অল্প অপেক্ষা করে সম্পূর্ণ নতুন সেশনে আবার চেষ্টা হবে।
              logger("Pairing code request failed: " + (e && e.message) + " — নতুন সেশনে আবার চেষ্টা হবে।", "error");
              failStreak++;
              const wait = Math.min(15000 * failStreak, 120000);
              setTimeout(() => {
                if (me === sock && !me.authState.creds.registered) {
                  connect().catch((err) => logger("reconnect error: " + err.message, "error"));
                }
              }, wait);
            }
          } else if (qr) {
            try { require("qrcode-terminal").generate(qr, { small: true }); } catch (_) { console.log("QR:", qr); }
            logger("QR স্ক্যান করুন (WhatsApp > Linked devices)", "[ WHATSAPP ]");
          }
        }

        if (connection === "open") {
          attempts = 0;
          failStreak = 0;
          pairAttempts = 0;
          restrictedStrikes = 0;
          const offlineMs = offlineSince ? Date.now() - offlineSince : 0;
          const firstOpen = !everReady;
          everReady = true;
          offlineSince = 0;
          unpairedSince = 0;
          logoutStrikes = 0;
          replacedStrikes = 0;
          clearPair();
          writePairState({ status: "connected", number: cfg.botNumber });
          const user = me.user || {};
          const credsMe = (me.authState && me.authState.creds && me.authState.creds.me) || {};
          S.setBot([user.id, user.lid, credsMe.id, credsMe.lid]);
          S.learnMapping(user.id, user.lid || credsMe.lid);
          S.rememberJid(user.id);
          ready = true;
          store.flush().catch(() => {});
          waiters.splice(0).forEach((w) => w.resolve());
          const pn = S.idFromJid(user.id);
          banner(["WHATSAPP CONNECTED ✔", "Bot: +" + pn + (user.name ? " (" + user.name + ")" : ""), "Credit: " + credit.CREDIT]);
          if (cfg.botNumber && pn !== cfg.botNumber) {
            logger(`সতর্কতা: কনফিগে বট নাম্বার ${cfg.botNumber}, কিন্তু লগইন হয়েছে ${pn} দিয়ে।`, "warn");
          }
          // অ্যাডমিন নোটিফাই: প্রথম চালুতে, আর লম্বা সময় অফলাইন থেকে ফিরলে
          if (firstOpen || !notifiedOnce || offlineMs >= 30 * 60000) {
            notifiedOnce = true;
            notifyAdmins(me, pn, offlineMs).catch(() => {});
          }
        }

        if (connection === "close") {
          ready = false;
          const wasRegistered = !!me.authState.creds.registered;
          if ((everReady || wasRegistered) && !offlineSince) offlineSince = Date.now();
          const err = (lastDisconnect && lastDisconnect.error) || {};
          const code = err.output && err.output.statusCode;
          const reason = [err.message, err.output && err.output.payload && err.output.payload.message, err.data && JSON.stringify(err.data)].filter(Boolean).join(" | ");
          logger("Connection closed (code " + code + ")" + (reason ? " — " + reason : "") + (me.authState.creds.registered ? "" : " [লিংক হয়নি]"), "warn");
          if (stopped) return;
          // একই সেশন দুই জায়গায় চললে (যেমন রিডিপ্লয়ের সময় পুরনো-নতুন ইনস্ট্যান্স একসাথে) WhatsApp একটাকে ফেলে দেয়।
          // সাথে সাথে আবার ঢুকলে দুই ইনস্ট্যান্স পাল্লা দেয় আর শেষে ডিভাইসটাই লগআউট হয় — তাই ধীরে ধীরে চেষ্টা।
          if (code === DisconnectReason.connectionReplaced && lifecycle.config().replacedAction === "stop") {
            // অন্য ইনস্ট্যান্স এই সেশন নিয়ে নিয়েছে → এটাই পুরনো রান। আবার ঢুকে নতুনটাকে ফেলার বদলে নিজে বন্ধ।
            const sec = lifecycle.config().replacedSec;
            logger(`[WA-CONFLICT] সেশন অন্য ইনস্ট্যান্স নিয়ে নিয়েছে (code 440) — এটা পুরনো রান, ${sec}s পর নিজে বন্ধ হচ্ছে।`, "warn");
            await sleep(sec * 1000);
            return lifecycle.stopRun("সেশন অন্য ইনস্ট্যান্স নিয়ে নিয়েছে (440) — পুরনো রান বন্ধ", lcHooks)
              .catch((e) => logger("stopRun error: " + (e && e.message), "error"));
          }
          if (code === DisconnectReason.connectionReplaced) {
            replacedStrikes++;
            const wait = Math.min(60000 * replacedStrikes, 600000);
            logger(`[WA-CONFLICT] একই সেশন অন্য কোথাও চালু আছে (code 440) — পুরনো ডিপ্লয়/অন্য ডিভাইসে চলা বট বন্ধ করুন। ${Math.round(wait / 1000)}s পর আবার চেষ্টা...`, "warn");
            await sleep(wait);
            return connect().catch((e) => logger("reconnect error: " + e.message, "error"));
          }
          // 403/411: WhatsApp এই নাম্বারের কানেকশন আটকেছে — ঘনঘন চেষ্টা করলে অবস্থা আরও খারাপ হয়
          if (code === DisconnectReason.forbidden || code === DisconnectReason.multideviceMismatch) {
            restrictedStrikes++;
            const waitMin = Math.min(10 * restrictedStrikes, 60);
            logger(`[WA-RESTRICTED] WhatsApp এই নাম্বারের কানেকশন আটকে দিয়েছে (code ${code}) — অ্যাকাউন্ট রেস্ট্রিক্ট/ব্যান বা সাময়িক ব্লক হতে পারে। ${waitMin} মিনিট পর নিজে নিজে আবার চেষ্টা হবে, রান বন্ধ হবে না। নাম্বার বদলাতে চাইলে bot-number.json-এ নতুন নাম্বার বসিয়ে রিডিপ্লয় দিন — পুরনো সেশন নিজে নিজে মুছে নতুন কোড আসবে।`, "error");
            await sleep(waitMin * 60000);
            return connect().catch((e) => logger("reconnect error: " + e.message, "error"));
          }
          if (code === DisconnectReason.loggedOut) {
            // প্রথম 401-এ সেশন মুছি না: সাময়িক সমস্যা হলে একই সেশনে ফিরে আসবে; সত্যিই লগআউট হলে ২য়বারও 401 আসবে
            if (wasRegistered && logoutStrikes < 1) {
              logoutStrikes++;
              logger("[WA-WARN] WhatsApp লগআউট সিগন্যাল (code 401) পেয়েছে — সেশন না মুছে ২০ সেকেন্ড পর একবার আবার চেষ্টা করছি...", "warn");
              await sleep(20000);
              return connect().catch((e) => logger("reconnect error: " + e.message, "error"));
            }
            logger(wasRegistered ? "[WA-LOGOUT] WhatsApp থেকে লগআউট হয়ে গেছে (Linked devices থেকে ডিভাইস সরে গেছে) — নতুন Pairing Code নেওয়া হবে।" : "লিংক সফল হয়নি (কোড বসানোর আগেই কানেকশন বন্ধ) — নতুন কোড নেওয়া হবে।", "error");
            await wipeSession("লগআউট হওয়া সেশন আর চলবে না");
            logoutStrikes = 0;
            let wait = 3000;
            if (!wasRegistered) {
              failStreak++;
              wait = Math.min(10000 * failStreak, 120000);
              logger(`বারবার কোড চাইলে WhatsApp কিছুক্ষণ লিংক আটকে দেয়, তাই ${Math.round(wait / 1000)}s পর নতুন কোড আসবে।`, "warn");
            }
            await sleep(wait);
            return connect().catch((e) => logger("reconnect error: " + e.message, "error"));
          }
          if (code === DisconnectReason.badSession) {
            // নষ্ট/অসম্পূর্ণ সেশন — এটা দিয়ে যতবারই ঢুকুন, লিংক হবে না। মুছে নতুন কোড।
            await wipeSession("সেশন নষ্ট হয়ে গেছে (code 500)");
            await sleep(5000);
            return connect().catch((e) => logger("reconnect error: " + e.message, "error"));
          }
          if (code === DisconnectReason.restartRequired) {
            return connect().catch((e) => logger("reconnect error: " + e.message, "error"));
          }
          attempts++;
          if (!wasRegistered) failStreak++;
          const delay = wasRegistered
            ? Math.min(3000 * Math.pow(2, Math.min(attempts, 4)), 30000)
            : Math.min(5000 * Math.max(failStreak, 1), 60000);
          if (!wasRegistered) logger("লিংক শেষ হয়নি — পরের কোড সম্পূর্ণ নতুন সেশনে আসবে (আগের কোড আর বসাবেন না)।", "warn");
          logger(`Reconnecting in ${Math.round(delay / 1000)}s...`, "[ WHATSAPP ]");
          await sleep(delay);
          connect().catch((e) => logger("reconnect error: " + e.message, "error"));
        }
      });

      me.ev.on("messages.upsert", async (up) => {
        if (me !== sock) return;
        try {
          for (const ev of await mapper.fromUpsert(up)) emit(ev);
          if (cfg.autoRead && up.type === "notify") {
            me.readMessages((up.messages || []).filter((m) => m.key && !m.key.fromMe).map((m) => m.key)).catch(() => {});
          }
        } catch (e) { logger("upsert error: " + e.message, "error"); }
      });
      me.ev.on("messages.reaction", async (r) => {
        try { for (const ev of await mapper.fromReactions(r)) emit(ev); } catch (_) {}
      });
      me.ev.on("group-participants.update", async (u) => {
        try { for (const ev of await mapper.fromGroupParticipants(u)) emit(ev); } catch (_) {}
      });
      me.ev.on("groups.update", async (u) => {
        try { for (const ev of await mapper.fromGroupsUpdate(u)) emit(ev); } catch (_) {}
      });
      me.ev.on("contacts.upsert", (c) => mapper.learnContacts(c));
      me.ev.on("contacts.update", (c) => mapper.learnContacts(c));
      me.ev.on("lid-mapping.update", (m) => {
        try { if (m && m.lid && m.pn) S.learnMapping(m.lid, m.pn); } catch (_) {}
      });
    }

    await connect();
    api.__invalidateGroup = invalidateGroup;
    return api;
  })();
  started.catch(() => { started = null; });
  return started;
}

module.exports = { start };
