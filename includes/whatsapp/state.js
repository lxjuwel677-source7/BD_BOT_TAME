// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/state.js
//
// হোয়াটসঅ্যাপের JID (8801xxxxxxxxx@s.whatsapp.net / 1234@lid / 1203...@g.us) আর
// মিরাই কমান্ডের "সংখ্যার আইডি" (userID / threadID) এর মধ্যে অনুবাদ করে।
//   • ইউজার আইডি  = ফোন নাম্বার (880...) — না পেলে LID-এর সংখ্যা
//   • গ্রুপ থ্রেড আইডি = গ্রুপ JID-এর সংখ্যা অংশ (১৮ ডিজিট, তাই "length > 16" চেক কাজ করে)
//   • ইনবক্স থ্রেড আইডি = ওই ইউজারের আইডি (senderID == threadID)
// ══════════════════════════════════════════════
"use strict";

const fs = require("fs");
const path = require("path");

const lidToPn = new Map(); // lid সংখ্যা → ফোন নাম্বার
const pnToLid = new Map();
const idToJid = new Map(); // আইডি → পাঠানোর জন্য সেরা JID
const groupIds = new Set();
const names = new Map(); // আইডি → নাম
const botIds = new Set();
let botPn = ""; // বটের নিজের ফোন-নাম্বার আইডি (LID এলেও এটাই ধরা হয়)

const MAX_MSGS = 8000;
const msgs = new Map(); // messageID → { key, message, jid, threadID }

let resolver = null; // async (lidJid) => pnJid | null
let persistFile = null;
let persistTimer = null;

const digits = (v) => String(v == null ? "" : v).replace(/\D/g, "");

function splitJid(jid) {
  const s = String(jid || "");
  const at = s.indexOf("@");
  const left = at < 0 ? s : s.slice(0, at);
  const server = at < 0 ? "" : s.slice(at + 1);
  const user = left.split(":")[0];
  return { user, server, device: left.includes(":") ? left.split(":")[1] : null };
}

const isLidJid = (jid) => splitJid(jid).server === "lid";
const isPnJid = (jid) => splitJid(jid).server === "s.whatsapp.net";
const isGroupJid = (jid) => splitJid(jid).server === "g.us";

function learnMapping(a, b) {
  if (!a || !b) return;
  const x = splitJid(a);
  const y = splitJid(b);
  let lid = null;
  let pn = null;
  if (x.server === "lid" && y.server === "s.whatsapp.net") { lid = x.user; pn = y.user; }
  else if (y.server === "lid" && x.server === "s.whatsapp.net") { lid = y.user; pn = x.user; }
  if (!lid || !pn) return;
  if (lidToPn.get(lid) === pn) return;
  lidToPn.set(lid, pn);
  pnToLid.set(pn, lid);
  // আগে LID আইডি দিয়ে জমানো নাম/JID থাকলে নতুন আইডিতে সরিয়ে নেওয়া
  if (names.has(lid) && !names.has(pn)) names.set(pn, names.get(lid));
  idToJid.set(pn, `${pn}@s.whatsapp.net`);
  scheduleSave();
}

function idFromJid(jid) {
  if (!jid) return "";
  const { user, server } = splitJid(jid);
  // বটের নিজের PN/LID যাই আসুক, সবসময় একই আইডি (api.getCurrentUserID()-এর সাথে মিলতে হবে)
  if (botPn && botIds.has(user)) return botPn;
  if (server === "lid") return lidToPn.get(user) || user;
  return user;
}

function rememberJid(jid) {
  if (!jid) return;
  const { user, server } = splitJid(jid);
  if (!user) return;
  const id = idFromJid(jid);
  if (server === "g.us") {
    groupIds.add(id);
    idToJid.set(id, `${user}@g.us`);
  } else if (server === "lid") {
    const pn = lidToPn.get(user);
    idToJid.set(id, pn ? `${pn}@s.whatsapp.net` : `${user}@lid`);
  } else if (server === "s.whatsapp.net") {
    idToJid.set(id, `${user}@s.whatsapp.net`);
  }
}

function looksLikeGroupId(id) {
  const s = String(id);
  return groupIds.has(s) || s.includes("-") || (s.length >= 18 && /^\d+$/.test(s));
}

function jidFromId(id) {
  const s = String(id == null ? "" : id).trim();
  if (!s) return "";
  if (s.includes("@")) return s;
  if (idToJid.has(s)) return idToJid.get(s);
  if (looksLikeGroupId(s)) return `${s}@g.us`;
  return `${s}@s.whatsapp.net`;
}

/** LID থেকে ফোন নাম্বার বের করার চেষ্টা (Baileys যদি সাপোর্ট করে) */
async function ensureResolved(jid) {
  try {
    if (!jid || !isLidJid(jid)) return;
    const { user } = splitJid(jid);
    if (lidToPn.has(user) || !resolver) return;
    const pn = await resolver(`${user}@lid`);
    if (pn) learnMapping(`${user}@lid`, pn);
  } catch (_) {}
}

function setResolver(fn) { resolver = typeof fn === "function" ? fn : null; }

/* ───────── বটের নিজের আইডি ───────── */
function setBot(ids) {
  botIds.clear();
  botPn = "";
  for (const j of ids || []) {
    if (!j) continue;
    const { user, server } = splitJid(j);
    if (!user) continue;
    botIds.add(user);
    if (server === "s.whatsapp.net" && !botPn) botPn = user;
  }
}
const isBotId = (id) => botIds.has(String(id)) || botIds.has(idFromJid(String(id)));

/* ───────── নাম ক্যাশ ───────── */
function setName(id, name) {
  const key = String(id || "");
  const val = String(name || "").trim();
  if (!key || !val) return;
  if (names.get(key) === val) return;
  names.set(key, val);
  scheduleSave();
}

function getName(id) {
  const key = String(id || "");
  if (names.has(key)) return names.get(key);
  const pn = lidToPn.get(key);
  if (pn && names.has(pn)) return names.get(pn);
  return null;
}

function displayName(id) {
  const n = getName(id);
  if (n) return n;
  const s = String(id || "");
  // LID হলে নাম্বার দেখানো ভুল হবে — তাই সাধারণ নাম
  if (s && !pnToLid.has(s) && lidToPn.has(s) === false && s.length <= 13 && /^\d+$/.test(s)) return "+" + s;
  return s && /^\d{8,13}$/.test(s) ? "+" + s : "WhatsApp User";
}

/* ───────── মেসেজ স্টোর (unsend / react / reply / media-র জন্য) ───────── */
function putMsg(entry) {
  if (!entry || !entry.key || !entry.key.id) return;
  const id = entry.key.id;
  if (msgs.has(id)) msgs.delete(id);
  msgs.set(id, entry);
  while (msgs.size > MAX_MSGS) msgs.delete(msgs.keys().next().value);
}
const getMsg = (id) => msgs.get(String(id)) || null;
const hasMsg = (id) => msgs.has(String(id));

/* ───────── ফাইলে সংরক্ষণ (নাম + lid ম্যাপ) ───────── */
function init(sessionDir) {
  try {
    fs.mkdirSync(sessionDir, { recursive: true });
    persistFile = path.join(sessionDir, "juwel_names.json");
    if (fs.existsSync(persistFile)) {
      const j = JSON.parse(fs.readFileSync(persistFile, "utf8"));
      for (const [k, v] of Object.entries(j.names || {})) names.set(k, v);
      for (const [k, v] of Object.entries(j.lid || {})) { lidToPn.set(k, v); pnToLid.set(v, k); }
    }
  } catch (e) {
    console.log("[WA-STATE] load error:", e.message);
  }
}

function scheduleSave() {
  if (!persistFile || persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const out = { names: Object.fromEntries(names), lid: Object.fromEntries(lidToPn) };
      fs.writeFileSync(persistFile, JSON.stringify(out));
    } catch (_) {}
  }, 5000);
  if (persistTimer.unref) persistTimer.unref();
}

/* ───────── কনফিগ (config.json → WHATSAPP + env) ───────── */
function normalizeNumber(v) {
  let d = digits(v);
  if (!d) return "";
  // বাংলাদেশি লোকাল ফরম্যাট 01XXXXXXXXX → 8801XXXXXXXXX
  if (d.length === 11 && d.startsWith("01")) d = "88" + d;
  return d;
}

function waConfig() {
  const root = path.join(__dirname, "..", "..");
  let c = {};
  try { c = JSON.parse(fs.readFileSync(path.join(root, "bot-number.json"), "utf8")); } catch (_) {}
  const vol = process.env.RAILWAY_VOLUME_MOUNT_PATH;
  const sessionDir = path.resolve(
    root,
    process.env.WA_SESSION_DIR || (vol ? path.join(vol, "wa_session") : c.SESSION_DIR || "wa_session")
  );
  const num = (v, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : d);
  // অ্যাডমিন নাম্বার: bot-number.json / ENV-এ না থাকলে config.json-এর ADMINBOT/DEVELOPER
  // থেকেই নেওয়া হয় — যাতে আলাদা করে কিছু সেট না করলেও চালু হওয়ার নোটিফাই অ্যাডমিন পান।
  let mainCfg = {};
  try { mainCfg = JSON.parse(fs.readFileSync(path.join(root, "config.json"), "utf8")) || {}; } catch (_) {}
  const plausiblePhone = (d) => d.length >= 10 && d.length <= 13 && !/^(\d)\1{7,}$/.test(d);
  const admins = []
    .concat(c.ADMIN_NUMBERS || [], String(process.env.WA_ADMINS || "").split(/[,\s]+/),
            mainCfg.ADMINBOT || [], mainCfg.DEVELOPER || [])
    .map(normalizeNumber)
    .filter(plausiblePhone);
  return {
    botNumber: normalizeNumber(process.env.WA_BOT_NUMBER || c.BOT_NUMBER),
    usePairingCode: String(process.env.WA_USE_QR || "").toLowerCase() === "true" ? false : c.USE_PAIRING_CODE !== false,
    sessionDir,
    sendGapMs: num(process.env.WA_SEND_GAP_MS, num(c.SEND_GAP_MS, 1200)),
    maxPerMinute: num(process.env.WA_MAX_PER_MIN, num(c.MAX_PER_MINUTE, 25)),
    maxAgeSec: num(c.IGNORE_OLDER_THAN_SEC, 120),
    autoRead: c.AUTO_READ === true,
    logLevel: process.env.WA_LOG_LEVEL || c.LOG_LEVEL || "silent",
    notifyAdmins: String(process.env.WA_NOTIFY_ADMIN || "").toLowerCase() === "false" ? false : c.NOTIFY_ADMIN !== false,
    admins: [...new Set(admins)]
  };
}

module.exports = {
  digits, splitJid, isLidJid, isPnJid, isGroupJid,
  learnMapping, idFromJid, rememberJid, jidFromId, looksLikeGroupId, ensureResolved, setResolver,
  setBot, isBotId, botIds,
  setName, getName, displayName, names,
  putMsg, getMsg, hasMsg,
  init, normalizeNumber, waConfig,
  maps: { lidToPn, pnToLid, idToJid, groupIds }
};
