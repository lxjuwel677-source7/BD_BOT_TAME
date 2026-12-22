// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/byebye.js — বট বন্ধ হওয়ার আগে গ্রুপগুলোতে "বন্ধ হচ্ছে" নোটিশ
//
//  • listen.js থেকে install(api) ডাকা হয়; এটা global.__juwelGroupStopNotice(reason) বসায়
//  • Script/commands/juwelalert.js বন্ধ হওয়ার সময় (SIGTERM/SIGINT/ক্র্যাশ) এটা ডাকে
//  • রেট-লিমিট এড়াতে: সর্বোচ্চ গ্রুপ সংখ্যা, প্রতি মেসেজের মাঝে বিরতি, মোট সময়সীমা ও কুলডাউন আছে
//
// ENV (ঐচ্ছিক):
//   JUWEL_BYEBYE=off            পুরো ফিচার বন্ধ
//   JUWEL_BYEBYE_MAX=40         সর্বোচ্চ কতগুলো গ্রুপে যাবে (ডিফল্ট 40)
//   JUWEL_BYEBYE_GAP_MS=350     দুই গ্রুপের মাঝে বিরতি
//   JUWEL_BYEBYE_WAIT_MS=7000   মোট সর্বোচ্চ অপেক্ষা
//   JUWEL_BYEBYE_COOLDOWN_MIN=10  রিস্টার্ট-লুপে বারবার নোটিশ আটকাতে (মিনিট)
// ══════════════════════════════════════════════
"use strict";

const fs = require("fs");
const path = require("path");

const CREDIT = "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐";
const STATE_FILE = path.join(__dirname, "..", "Script", "commands", "cache", "byebye_state.json");

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function enabled() { return String(process.env.JUWEL_BYEBYE || "").toLowerCase() !== "off"; }

function readState() { try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) || {}; } catch (_) { return {}; } }
function writeState(o) {
  try { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true }); fs.writeFileSync(STATE_FILE, JSON.stringify(o)); } catch (_) {}
}

function dhakaTime() {
  try { return new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka", hour12: true }); }
  catch (_) { return new Date().toISOString(); }
}

function shortReason(reason) {
  const r = String(reason || "").replace(/\s+/g, " ").trim();
  return r ? (r.length > 120 ? r.slice(0, 117) + "..." : r) : "";
}

function noticeText(reason) {
  const name = (global.config && global.config.BOTNAME) || "Bot";
  const r = shortReason(reason);
  return [
    "╭━━━━━━━━━━━━━━━━━━━━━━╮",
    "┃  ⚠️ BOT SHUTTING DOWN",
    "┣━━━━━━━━━━━━━━━━━━━━━━┫",
    "┃ 🤖 Bot: " + name,
    "┃ 🕒 Time: " + dhakaTime(),
    r ? "┃ 📌 Reason: " + r : null,
    "┃ ⏳ বট কিছুক্ষণের জন্য বন্ধ হচ্ছে, আবার চালু হলে জানানো হবে।",
    "┣━━━━━━━━━━━━━━━━━━━━━━┫",
    "┃ 👑 Credit: " + CREDIT,
    "╰━━━━━━━━━━━━━━━━━━━━━━╯"
  ].filter(Boolean).join("\n");
}

async function groupTargets(api) {
  let ids = [];
  try {
    if (typeof api.getThreadList === "function") {
      const list = await Promise.resolve(api.getThreadList(0, null, []));
      if (Array.isArray(list)) ids = list.filter((t) => t && t.isGroup !== false && t.threadID).map((t) => String(t.threadID));
    }
  } catch (_) {}
  if (!ids.length) {
    try { ids = ((global.data && global.data.allThreadID) || []).map(String); } catch (_) {}
  }
  return [...new Set(ids)];
}

let sending = null;

async function sendNotice(api, reason) {
  if (!enabled()) return 0;
  const cool = num(process.env.JUWEL_BYEBYE_COOLDOWN_MIN, 10) * 60000;
  const st = readState();
  if (st.at && Date.now() - st.at < cool) return 0; // রিস্টার্ট-লুপে স্প্যাম নয়

  const max = num(process.env.JUWEL_BYEBYE_MAX, 40);
  const gap = num(process.env.JUWEL_BYEBYE_GAP_MS, 350);
  const deadline = Date.now() + num(process.env.JUWEL_BYEBYE_WAIT_MS, 7000);

  const targets = (await groupTargets(api)).slice(0, max);
  if (!targets.length) return 0;
  writeState({ at: Date.now(), groups: targets.length });

  const text = noticeText(reason);
  let sent = 0;
  for (const tid of targets) {
    if (Date.now() > deadline) break;
    try {
      await Promise.race([
        new Promise((resolve) => {
          try {
            const r = api.sendMessage(text, tid, () => resolve());
            if (r && typeof r.then === "function") r.then(resolve, resolve);
          } catch (_) { resolve(); }
        }),
        sleep(2500)
      ]);
      sent++;
    } catch (_) {}
    await sleep(gap);
  }
  console.log("[BYEBYE] বন্ধের নোটিশ গেছে " + sent + "টি গ্রুপে");
  return sent;
}

function install(api) {
  if (!api) return;
  global.__juwelGroupStopNotice = function (reason) {
    if (!sending) sending = sendNotice(api, reason).catch(() => 0);
    return sending;
  };
}

module.exports = { install, sendNotice, noticeText, CREDIT };
