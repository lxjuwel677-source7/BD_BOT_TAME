// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/sessionstore.js — WhatsApp সেশন রিডিপ্লয়েও টিকিয়ে রাখে (ফ্রি Upstash Redis-এ)
//
// কেন: Render (ফ্রি) বা ডিস্কহীন হোস্টে প্রতি ডিপ্লয়ে wa_session ফোল্ডার মুছে যায় → প্রতিবার নতুন
//      Pairing Code → ফোনের Linked devices-এ প্রতিবার একটা করে ডিভাইস জমে → সীমা পূর্ণ হলে WhatsApp
//      আর লিংক নিতে চায় না ("already linked"/"couldn't link").
//
// কীভাবে: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN থাকলে (ENV অথবা bot-number.json)
//   • বট চালুর আগে Redis থেকে সেশন ফাইল নামিয়ে আনে  → কোড ছাড়াই আগের সেশনে ফিরে আসে
//   • প্রতি ১০ সেকেন্ডে শুধু বদলানো ফাইল Redis-এ তোলে
//   • "owner" টোকেন: নতুন রান চালু হলেই পুরনো রানের আপলোড বন্ধ হয়ে যায় (পুরনোটা নতুন সেশন নষ্ট করতে পারে না)
// না থাকলে: কিছুই করে না (আগের মতোই লোকাল ফোল্ডার)।
//
// ⚠️ "already linked" ফিক্স (2026-12-21):
//   • অর্ধেক-লিংক হওয়া সেশন (কোড চাওয়া হয়েছে, কিন্তু registered=false) Redis-এ তোলা হয় না,
//     আর Redis/লোকালে থাকলে চালুর আগেই মুছে ফেলা হয়। আগের কোড ওই মরা সেশনটাই বারবার
//     ফিরিয়ে আনত — তাই নতুন রানে কোড বসালে WhatsApp বলত "already linked"।
//   • সেশনের নাম্বার আর bot-number.json-এর নাম্বার না মিললে (নাম্বার বদলালে) পুরনো সেশন মুছে যায়।
//   • লগআউট/মরা সেশন হলে wipe() দিয়ে Redis থেকেও মুছে যায়, শুধু লোকাল থেকে নয়।
// ══════════════════════════════════════════════
"use strict";

const https = require("https");
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const logger = require("../../utils/log");
const { pick } = require("./lifecycle");

const SYNC_MS = 10000;
const MAX_BODY = 400 * 1024; // Upstash রিকোয়েস্ট সীমার ভেতরে থাকতে

let conf = null;
let dir = "";
let key = "";
let ownerKey = "";
let ownerId = "";
let timer = null;
let busy = false;
let enabled = false;   // সিঙ্ক চালু?
let botNumber = "";    // এই রানের বট নাম্বার (সেশন যাচাইয়ের জন্য)
const hashes = new Map(); // ফাইল → হ্যাশ (Redis-এ যা আছে)

function load() {
  const url = pick("UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_URL").replace(/\/+$/, "");
  const token = pick("UPSTASH_REDIS_REST_TOKEN", "UPSTASH_REDIS_REST_TOKEN");
  return url && token ? { url, token } : null;
}

function post(pathname, body, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(conf.url + pathname); } catch (e) { return reject(new Error("UPSTASH_REDIS_REST_URL ভুল")); }
    const lib = u.protocol === "http:" ? http : https;
    const payload = JSON.stringify(body);
    const req = lib.request({
      method: "POST", hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search,
      headers: { Authorization: `Bearer ${conf.token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
    }, (res) => {
      let d = "";
      res.on("data", (c) => { d += c; });
      res.on("end", () => {
        let j = null;
        try { j = JSON.parse(d); } catch (_) {}
        if (res.statusCode >= 200 && res.statusCode < 300 && j) return resolve(j);
        reject(new Error(`Upstash ${res.statusCode}: ${String(d).slice(0, 160)}`));
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

async function cmd(args) {
  const j = await post("", args);
  if (j.error) throw new Error(j.error);
  return j.result;
}
async function pipeline(cmds) {
  const arr = await post("/pipeline", cmds);
  if (!Array.isArray(arr)) throw new Error("pipeline উত্তর ভুল");
  for (const r of arr) if (r && r.error) throw new Error(r.error);
  return arr.map((r) => r && r.result);
}

const md5 = (s) => crypto.createHash("md5").update(s).digest("hex");

/** creds.json-এর ভেতর থেকে registered + মালিক নাম্বার বের করে */
function credsInfo(content) {
  try {
    const c = JSON.parse(String(content || ""));
    const meId = c && c.me && c.me.id ? String(c.me.id) : "";
    // "8801xxxxxxxxx:12@s.whatsapp.net" → "8801xxxxxxxxx"
    const meNumber = meId.split("@")[0].split(":")[0].replace(/\D/g, "");
    return { registered: !!(c && c.registered), meNumber };
  } catch (_) {
    return { registered: false, meNumber: "" };
  }
}

/**
 * সেশনটা আবার ব্যবহার করা যাবে কিনা।
 * শুধু পুরোপুরি লিংক হওয়া (registered=true) আর এই নাম্বারের সেশনই চলবে।
 * অর্ধেক-লিংক (কোড চাওয়া হয়েছিল, লিংক শেষ হয়নি) বা অন্য নাম্বারের সেশন = মরা সেশন,
 * ওটা দিয়ে আবার কোড চাইলে WhatsApp "already linked" বলে।
 */
function isUsableCreds(content, number) {
  const info = credsInfo(content);
  if (!info.registered || !info.meNumber) return false;
  const want = String(number || "").replace(/\D/g, "");
  return !want || info.meNumber === want;
}

function localCredsContent() {
  try { return fs.readFileSync(path.join(dir, "creds.json"), "utf8"); } catch (_) { return null; }
}

function readLocal() {
  const out = new Map();
  let names = [];
  try { names = fs.readdirSync(dir); } catch (_) { return out; }
  for (const f of names) {
    const p = path.join(dir, f);
    try {
      if (!fs.statSync(p).isFile() || f.endsWith(".tmp")) continue;
      out.set(f, fs.readFileSync(p, "utf8"));
    } catch (_) {}
  }
  return out;
}

/** চালুর আগে: Redis → লোকাল ফোল্ডার। ব্যর্থ হলে সিঙ্ক বন্ধ (ভালো সেশন নষ্ট না করতে)। */
async function restore(sessionDir, number) {
  conf = load();
  dir = sessionDir;
  botNumber = String(number || "").replace(/\D/g, "");
  // Redis থাকুক বা না থাকুক: লোকালে মরা/অর্ধেক-লিংক/অন্য নাম্বারের সেশন থাকলে আগে মুছো,
  // নইলে নতুন নাম্বারের কোড পুরনো পরিচয়ে চাওয়া হয় আর WhatsApp বলে "already linked"।
  try {
    const local = localCredsContent();
    if (local !== null && !isUsableCreds(local, botNumber)) {
      const info = credsInfo(local);
      fs.rmSync(dir, { recursive: true, force: true });
      try { logger(`[SESSION] পুরনো ${info.registered ? "অন্য নাম্বারের" : "অর্ধেক-লিংক হওয়া"} সেশন পাওয়া গেছে — মুছে ফেলা হলো, নতুন Pairing Code আসবে।`, "warn"); } catch (_) {}
    }
  } catch (_) {}
  if (!conf) return false;
  const id = botNumber || "default";
  key = `wa_session:${id}`;
  ownerKey = `wa_session_owner:${id}`;
  ownerId = crypto.randomBytes(8).toString("hex");
  try {
    fs.mkdirSync(dir, { recursive: true });
    const hasLocal = fs.existsSync(path.join(dir, "creds.json"));
    let flat = await cmd(["HGETALL", key]);
    // Redis-এ মরা/অর্ধেক-লিংক সেশন থাকলে সেটা ফিরিয়ে আনা যাবে না — মুছে দাও,
    // নইলে প্রতি রিডিপ্লয়ে ওই মরা সেশনই ফিরে আসবে আর কোড কাজ করবে না।
    if (Array.isArray(flat) && flat.length) {
      let remoteCreds = null;
      for (let i = 0; i < flat.length; i += 2) {
        if (String(flat[i]) === "creds.json") remoteCreds = String(flat[i + 1]);
      }
      if (remoteCreds === null || !isUsableCreds(remoteCreds, botNumber)) {
        logger("[SESSION] Redis-এ পুরনো মরা/অর্ধেক-লিংক সেশন ছিল — মুছে ফেলা হলো, নতুন Pairing Code আসবে।", "warn");
        try { await cmd(["DEL", key]); } catch (_) {}
        flat = [];
        hashes.clear();
      }
    }
    let n = 0;
    if (Array.isArray(flat) && flat.length && !hasLocal) {
      for (let i = 0; i < flat.length; i += 2) {
        const name = path.basename(String(flat[i]));
        fs.writeFileSync(path.join(dir, name), String(flat[i + 1]));
        hashes.set(name, md5(String(flat[i + 1])));
        n++;
      }
      logger(`[SESSION] Redis থেকে সেশন ফিরিয়ে আনা হয়েছে (${n} ফাইল) — নতুন কোড লাগবে না।`, "warn");
    } else if (!flat || !flat.length) {
      logger("[SESSION] Redis-এ আগের সেশন নেই — প্রথমবার লিংকের পর থেকে সেভ হবে।", "warn");
    } else {
      for (let i = 0; i < flat.length; i += 2) hashes.set(String(flat[i]), md5(String(flat[i + 1])));
    }
    await cmd(["SET", ownerKey, ownerId]); // আমি এখন মালিক; পুরনো রান আর আপলোড করতে পারবে না
    enabled = true;
    return true;
  } catch (e) {
    enabled = false;
    logger("[SESSION] Redis থেকে সেশন আনা যায়নি, সিঙ্ক বন্ধ রাখা হলো: " + (e && e.message), "error");
    return false;
  }
}

async function syncNow() {
  if (!enabled || busy) return;
  // লিংক শেষ না হওয়া পর্যন্ত সেশন Redis-এ তুলো না। অর্ধেক-লিংক creds উঠে গেলে
  // পরের রান ওটাই ফিরিয়ে আনে আর কোড বসালে "already linked" আসে।
  const localCreds = localCredsContent();
  if (localCreds === null || !isUsableCreds(localCreds, botNumber)) return;
  busy = true;
  try {
    const owner = await cmd(["GET", ownerKey]);
    if (owner !== ownerId) {
      enabled = false;
      logger("[SESSION] অন্য রান সেশনের মালিক হয়েছে — এই রানের আপলোড বন্ধ।", "warn");
      return;
    }
    const local = readLocal();
    const cmds = [];
    let size = 0;
    const flushChunk = async () => { if (cmds.length) { await pipeline(cmds.splice(0)); size = 0; } };
    for (const [f, content] of local) {
      const h = md5(content);
      if (hashes.get(f) === h) continue;
      cmds.push(["HSET", key, f, content]);
      size += content.length + f.length;
      hashes.set(f, h);
      if (size > MAX_BODY) await flushChunk();
    }
    for (const f of [...hashes.keys()]) {
      if (!local.has(f)) { cmds.push(["HDEL", key, f]); hashes.delete(f); }
    }
    await flushChunk();
  } catch (e) {
    // পরের রাউন্ডে আবার চেষ্টা হবে (হ্যাশ আপডেট হয়ে গেলেও ব্যর্থ ফাইল ধরতে পুরো মুছে দিই)
    hashes.clear();
    logger("[SESSION] আপলোড ত্রুটি: " + (e && e.message), "warn");
  } finally {
    busy = false;
  }
}

function startSync() {
  if (!enabled || timer) return;
  timer = setInterval(() => { syncNow(); }, SYNC_MS);
  if (timer.unref) timer.unref();
}

/** বন্ধ হওয়ার আগে শেষবার তুলে দেয় */
async function flush() { try { busy = false; await syncNow(); } catch (_) {} }
function stop() { if (timer) { clearInterval(timer); timer = null; } enabled = false; }

/**
 * লগআউট/মরা সেশন হলে Redis থেকেও পুরোপুরি মুছে দেয়।
 * শুধু লোকাল ফোল্ডার মুছলে পরের রানে Redis থেকে মরা সেশন ফিরে আসত।
 * অন্য রান মালিক হয়ে গেলে তার সেশন মোছে না।
 */
async function wipe() {
  hashes.clear();
  if (!conf || !key) return false;
  try {
    if (ownerKey && ownerId) {
      const owner = await cmd(["GET", ownerKey]);
      if (owner && owner !== ownerId) return false;
    }
    await cmd(["DEL", key]);
    logger("[SESSION] Redis থেকে পুরনো সেশন মুছে ফেলা হয়েছে — পরের রানে নতুন কোড কাজ করবে।", "warn");
    return true;
  } catch (e) {
    logger("[SESSION] Redis সেশন মোছা যায়নি: " + (e && e.message), "warn");
    return false;
  }
}

module.exports = { _syncNow: syncNow, _credsInfo: credsInfo, _isUsableCreds: isUsableCreds, restore, startSync, flush, stop, wipe, isEnabled: () => enabled };
