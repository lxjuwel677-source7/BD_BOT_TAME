// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/client.js
//
// হোয়াটসঅ্যাপ সংযোগ: Pairing Code লগইন, সেশন সেভ, অটো-রিকানেক্ট, ইভেন্ট ফরোয়ার্ড।
// ══════════════════════════════════════════════
"use strict";

const fs = require("fs");
const S = require("./state");
const credit = require("./credit");
const server = require("./localServer");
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

/* ───────── সেশন ব্যাকআপ (Volume ছাড়াই রিডিপ্লয়ে সেশন ফেরত পেতে) ───────── */
const zlib = require("zlib");
const pathMod = require("path");

function restoreSessionFromEnv(dir) {
  try {
    let src = process.env.WA_SESSION || process.env.WP_TOKEN || "";
    if (!src) {
      // appstate.json-এর মতো: প্রজেক্টের মূল ফোল্ডারে wa-session.txt থাকলে সেখান থেকে পড়া হবে
      try { src = fs.readFileSync(pathMod.join(__dirname, "..", "..", "wa-session.txt"), "utf8"); } catch (_) {}
    }
    const raw = String(src).replace(/\s+/g, "");
    const file = pathMod.join(dir, "creds.json");
    if (!raw || fs.existsSync(file)) return false;
    let buf = Buffer.from(raw, "base64");
    try { buf = zlib.gunzipSync(buf); } catch (_) {}
    const json = JSON.parse(buf.toString("utf8"));
    if (!json || !json.noiseKey) throw new Error("invalid session data");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(json));
    logger("WA_SESSION থেকে সেশন ফিরিয়ে আনা হয়েছে — নতুন কোড লাগবে না।", "[ WHATSAPP ]");
    return true;
  } catch (e) {
    logger("WA_SESSION পড়া যায়নি: " + e.message, "error");
    return false;
  }
}

function exportSession(dir) {
  try {
    const buf = fs.readFileSync(pathMod.join(dir, "creds.json"));
    return zlib.gzipSync(buf).toString("base64");
  } catch (_) {
    return null;
  }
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

/* ───────── Railway-তে টোকেন নিজে নিজে সেভ (একবার RAILWAY_API_TOKEN দিলে) ───────── */
function railwayAutoSave(value) {
  return new Promise((resolve) => {
    const e = process.env;
    if (!e.RAILWAY_API_TOKEN || !e.RAILWAY_PROJECT_ID || !e.RAILWAY_ENVIRONMENT_ID || !e.RAILWAY_SERVICE_ID) return resolve(false);
    const body = JSON.stringify({
      query: "mutation($input: VariableUpsertInput!){ variableUpsert(input: $input) }",
      variables: { input: { projectId: e.RAILWAY_PROJECT_ID, environmentId: e.RAILWAY_ENVIRONMENT_ID, serviceId: e.RAILWAY_SERVICE_ID, name: "WP_TOKEN", value, skipDeploys: true } }
    });
    const attempt = (header) => new Promise((res) => {
      const req = require("https").request("https://backboard.railway.app/graphql/v2", {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) }, header),
        timeout: 20000
      }, (r) => {
        let d = "";
        r.on("data", (c) => (d += c));
        r.on("end", () => { try { const j = JSON.parse(d); res(!j.errors && j.data && j.data.variableUpsert === true); } catch (_) { res(false); } });
      });
      req.on("error", () => res(false));
      req.on("timeout", () => { req.destroy(); res(false); });
      req.write(body);
      req.end();
    });
    attempt({ "Project-Access-Token": e.RAILWAY_API_TOKEN }).then((ok) => ok ? resolve(true) : attempt({ Authorization: "Bearer " + e.RAILWAY_API_TOKEN }).then(resolve));
  });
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
    if (!restoreSessionFromEnv(cfg.sessionDir) && !fs.existsSync(pathMod.join(cfg.sessionDir, "creds.json"))) {
      // Telegram-এ রাখা ব্যাকআপ থেকে নিজে নিজে ফিরিয়ে আনা (আপনাকে কিছু করতে হয় না)
      try {
        const txt = await require("./tgBackup").load();
        if (txt) { process.env.WP_TOKEN = txt.trim(); restoreSessionFromEnv(cfg.sessionDir); delete process.env.WP_TOKEN; }
      } catch (e) { logger("Telegram থেকে সেশন আনা যায়নি: " + e.message, "warn"); }
    }
    S.init(cfg.sessionDir);
    mergeAdmins(cfg.admins);
    let backupSent = false;
    let lastBackup = null;

    const baileys = require("@whiskeysockets/baileys");
    const {
      default: makeWASocket,
      useMultiFileAuthState,
      makeCacheableSignalKeyStore,
      fetchLatestBaileysVersion,
      Browsers,
      DisconnectReason
    } = baileys;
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
        logger("Logged out. Session deleted.", "[ WHATSAPP ]");
        setTimeout(() => process.exit(0), 500);
      }
    };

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

    async function connect() {
      if (stopped) return;
      const { state, saveCreds } = await useMultiFileAuthState(cfg.sessionDir);
      let version;
      try { version = (await fetchLatestBaileysVersion()).version; } catch (_) {}

      const old = sock;
      sock = makeWASocket({
        ...(version ? { version } : {}),
        logger: wlog,
        auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, wlog) },
        browser: Browsers.ubuntu("Chrome"),
        markOnlineOnConnect: false,
        syncFullHistory: false,
        generateHighQualityLinkPreview: false,
        keepAliveIntervalMs: 25000,
        getMessage: async (key) => {
          const e = key && S.getMsg(key.id);
          return e ? e.message : undefined;
        }
      });
      if (old) { try { old.ev.removeAllListeners(); old.end(undefined); } catch (_) {} }
      const me = sock;
      let pairRequested = false;

      me.ev.on("creds.update", saveCreds);

      me.ev.on("connection.update", async (u) => {
        if (me !== sock) return;
        const { connection, lastDisconnect, qr } = u;

        if ((qr || connection === "connecting") && !me.authState.creds.registered && !pairRequested) {
          if (cfg.usePairingCode && cfg.botNumber) {
            pairRequested = true;
            await sleep(2500);
            try {
              const code = await me.requestPairingCode(cfg.botNumber);
              lastCode = String(code).replace(/(.{4})(.+)/, "$1-$2");
              const expiresAt = Date.now() + PAIR_TTL_MS;
              pairBanner(lastCode, expiresAt, cfg.botNumber);
              clearPair();
              // রিফ্রেশ/রিপ্রিন্ট নেই: একটা কোড = একবার দেখানো; ২ মিনিট পর লাল EXPIRED, তারপর নতুন কোড
              pairTimer = setTimeout(() => {
                pairTimer = null;
                if (me !== sock || me.authState.creds.registered) return;
                expiredBanner(lastCode);
                connect().catch((e) => logger("reconnect error: " + e.message, "error"));
              }, PAIR_TTL_MS);
            } catch (e) {
              pairRequested = false;
              logger("Pairing code request failed: " + (e && e.message), "error");
            }
          } else if (qr) {
            try { require("qrcode-terminal").generate(qr, { small: true }); } catch (_) { console.log("QR:", qr); }
            logger("QR স্ক্যান করুন (WhatsApp > Linked devices)", "[ WHATSAPP ]");
          }
        }

        if (connection === "open") {
          attempts = 0;
          failStreak = 0;
          everReady = true;
          clearPair();
          const user = me.user || {};
          const credsMe = (me.authState && me.authState.creds && me.authState.creds.me) || {};
          S.setBot([user.id, user.lid, credsMe.id, credsMe.lid]);
          S.learnMapping(user.id, user.lid || credsMe.lid);
          S.rememberJid(user.id);
          ready = true;
          waiters.splice(0).forEach((w) => w.resolve());
          const pn = S.idFromJid(user.id);
          banner(["WHATSAPP CONNECTED ✔", "Bot: +" + pn + (user.name ? " (" + user.name + ")" : ""), "Credit: " + credit.CREDIT]);
          // ── সেশন ব্যাকআপ: WA_SESSION না থাকলে অ্যাডমিনের WhatsApp-এ পাঠানো হবে ──
          if (!process.env.WA_SESSION && !process.env.WP_TOKEN && !fs.existsSync(pathMod.join(__dirname, "..", "..", "wa-session.txt")) && !backupSent) {
            backupSent = true;
            setTimeout(async () => {
              const data = exportSession(cfg.sessionDir);
              if (!data || me !== sock) return;
              const admin = (global.config.ADMINBOT || []).map(String).find((x) => /^\d{8,13}$/.test(x));
              const head =
                "✅ বট লিংক হয়েছে।\n\nরিডিপ্লয়ের পর যাতে আবার কোড বসাতে না হয়, নিচের লম্বা লেখাটা কপি করে Railway/Render → Variables-এ নাম `WP_TOKEN` (বা `WA_SESSION`) দিয়ে বসান — অথবা প্রজেক্টের মূল ফোল্ডারে `wa-session.txt` নামে ফাইল বানিয়ে ভেতরে পেস্ট করুন। (এটা গোপন রাখুন, কাউকে দেবেন না। বসানো হলে এই মেসেজ ডিলিট করুন।)\n\nCredit: " + credit.CREDIT;
              console.log("\n" + PINK + "WA_SESSION (Variables-এ বসান, গোপন রাখুন):" + RST + "\n" + data + "\n");
              try {
                if (await require("./tgBackup").save(data)) {
                  lastBackup = data;
                  logger("সেশন Telegram-এ ব্যাকআপ হয়েছে — রিডিপ্লয়ে নিজে ফিরে আসবে, আপনাকে কিছু করতে হবে না।", "[ WHATSAPP ]");
                  return;
                }
              } catch (e) { logger("Telegram ব্যাকআপ হয়নি: " + e.message, "warn"); }
              if (await railwayAutoSave(data)) {
                logger("টোকেন Railway Variables-এ নিজে নিজে সেভ হয়েছে (WP_TOKEN) — আর কিছু করতে হবে না।", "[ WHATSAPP ]");
                return;
              }
              if (admin) {
                try {
                  await me.sendMessage(admin + "@s.whatsapp.net", { text: head });
                  await me.sendMessage(admin + "@s.whatsapp.net", { text: data });
                  logger("সেশন ব্যাকআপ অ্যাডমিনের WhatsApp-এ পাঠানো হয়েছে।", "[ WHATSAPP ]");
                } catch (e) { logger("ব্যাকআপ পাঠানো যায়নি: " + e.message, "warn"); }
              }
            }, 15000);
          }
          if (cfg.botNumber && pn !== cfg.botNumber) {
            logger(`সতর্কতা: কনফিগে বট নাম্বার ${cfg.botNumber}, কিন্তু লগইন হয়েছে ${pn} দিয়ে।`, "warn");
          }
        }

        if (connection === "close") {
          ready = false;
          const wasRegistered = !!me.authState.creds.registered;
          const err = (lastDisconnect && lastDisconnect.error) || {};
          const code = err.output && err.output.statusCode;
          const reason = [err.message, err.output && err.output.payload && err.output.payload.message, err.data && JSON.stringify(err.data)].filter(Boolean).join(" | ");
          logger("Connection closed (code " + code + ")" + (reason ? " — " + reason : "") + (me.authState.creds.registered ? "" : " [লিংক হয়নি]"), "warn");
          if (stopped) return;
          if (code === DisconnectReason.loggedOut) {
            logger(wasRegistered ? "WhatsApp থেকে লগআউট হয়ে গেছে — নতুন Pairing Code নেওয়া হবে।" : "লিংক সফল হয়নি (কোড বসানোর আগেই কানেকশন বন্ধ) — নতুন কোড নেওয়া হবে।", "error");
            try { fs.rmSync(cfg.sessionDir, { recursive: true, force: true }); S.init(cfg.sessionDir); } catch (_) {}
            let wait = 3000;
            if (!wasRegistered) {
              failStreak++;
              wait = Math.min(20000 * failStreak, 300000);
              logger(`বারবার কোড চাইলে WhatsApp কিছুক্ষণ লিংক আটকে দেয়, তাই ${Math.round(wait / 1000)}s পর নতুন কোড আসবে।`, "warn");
            }
            await sleep(wait);
            return connect().catch((e) => logger("reconnect error: " + e.message, "error"));
          }
          if (code === DisconnectReason.restartRequired) {
            return connect().catch((e) => logger("reconnect error: " + e.message, "error"));
          }
          attempts++;
          if (!wasRegistered) failStreak++;
          const delay = wasRegistered
            ? Math.min(3000 * Math.pow(2, Math.min(attempts, 4)), 30000)
            : Math.min(10000 * Math.max(failStreak, 1), 120000);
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

    // সেশনের চাবি সময়ের সাথে বদলায়, তাই প্রতি ৬ ঘণ্টায় ব্যাকআপ নতুন করা হয়
    const refresh = setInterval(async () => {
      try {
        if (!ready) return;
        const data = exportSession(cfg.sessionDir);
        if (data && data !== lastBackup && (await require("./tgBackup").save(data))) lastBackup = data;
      } catch (_) {}
    }, 6 * 60 * 60 * 1000);
    if (refresh.unref) refresh.unref();

    await connect();
    api.__invalidateGroup = invalidateGroup;
    return api;
  })();
  started.catch(() => { started = null; });
  return started;
}

module.exports = { start };
