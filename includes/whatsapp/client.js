// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/client.js
//
// হোয়াটসঅ্যাপ সংযোগ: Pairing Code লগইন, অটো-রিকানেক্ট, ইভেন্ট ফরোয়ার্ড।
// (সেশন কোথাও পাঠানো/ব্যাকআপ হয় না — শুধু বট নাম্বার বসিয়ে লগের কোড WhatsApp-এ দিলেই চালু।)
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
    S.init(cfg.sessionDir);
    mergeAdmins(cfg.admins);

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

    await connect();
    api.__invalidateGroup = invalidateGroup;
    return api;
  })();
  started.catch(() => { started = null; });
  return started;
}

module.exports = { start };
