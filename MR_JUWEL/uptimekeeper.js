"use strict";
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.5.0
// Project : 🤖 MR JUWEL Telegram Bot — Made by MR JUWEL (বিডি বট টিম / BD Bot Team)
/**
 * Uptime Keeper — GitHub-এ কোড অ্যাড/এডিট/ডিলিট করে রিডিপ্লয় হলেও আপটাইম হারায় না।
 * "আমি বেঁচে আছি" সময় (startedAt + lastBeat) বাইরে সেভ থাকে। সেভের জায়গা (অগ্রাধিকার):
 *   ১) Upstash Redis   — UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 *   ২) ভলিউম/ডিস্ক    — UPTIME_DIR / RAILWAY_VOLUME_MOUNT_PATH / RENDER_DISK_PATH
 *   ৩) টেলিগ্রাম (অটো) — বটের নিজের description-এ ছোট ট্যাগ (চ্যাটে কোনো মেসেজ যায় না); UPTIME_TG=off দিলে বন্ধ
 * কোনো কনফিগ ছাড়াই (৩) কাজ করে, তাই Railway/Render রিডিপ্লয়েও আপটাইম টিকে থাকে।
 */
const fs = require("fs");
const path = require("path");
const TAG = "JWUP|";
const REDIS_URL = String(process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || "";
const DIR = process.env.UPTIME_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.RENDER_DISK_PATH || "";
const FILE = DIR ? path.join(DIR, "uptime_state.json") : "";
const useTg = String(process.env.UPTIME_TG || "").toLowerCase() !== "off";
const KEY = "bot:uptime_state";
let baseDesc = "⏱ UPTIME KEEPER";

async function redis(cmd) {
  const r = await fetch(REDIS_URL, { method: "POST", headers: { Authorization: "Bearer " + REDIS_TOKEN, "content-type": "application/json" }, body: JSON.stringify(cmd) });
  return (await r.json()).result;
}
async function load(tg) {
  const tries = [];
  if (REDIS_URL && REDIS_TOKEN) tries.push(async () => JSON.parse(await redis(["GET", KEY])));
  if (FILE) tries.push(async () => JSON.parse(fs.readFileSync(FILE, "utf8")));
  if (useTg) tries.push(async () => {
    const d = (await tg.call("getMyDescription", {})).description || "";
    const i = d.indexOf(TAG);
    if (i === -1) { if (d.trim()) baseDesc = d.trim(); return null; }
    if (d.slice(0, i).trim()) baseDesc = d.slice(0, i).trim();
    return JSON.parse(d.slice(i + TAG.length));
  });
  let best = null;
  for (const t of tries) { try { const s = await t(); if (s && s.startedAt && s.lastBeat && (!best || s.lastBeat > best.lastBeat)) best = s; } catch (_) {} }
  return best;
}
let lastTg = 0;
async function save(tg, s) {
  const o = { startedAt: s.startedAt, lastBeat: Date.now(), stats: s.stats || { cmds: 0, msgs: 0 } };
  if (REDIS_URL && REDIS_TOKEN) redis(["SET", KEY, JSON.stringify(o)]).catch(() => {});
  if (FILE) { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(o)); } catch (_) {} }
  if (useTg && Date.now() - lastTg > 120000) {
    lastTg = Date.now();
    try { await tg.call("setMyDescription", { description: (baseDesc + "\n" + TAG + JSON.stringify(o)).slice(0, 512) }); } catch (_) {}
  }
}
module.exports = { load, save };
