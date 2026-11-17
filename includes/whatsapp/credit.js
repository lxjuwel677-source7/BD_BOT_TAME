// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/credit.js — ক্রেডিট সুরক্ষা
//
// ক্রেডিট লাইন (এই ফাইল, config.json-এর Author, Script/commands/Bot.js-এর credits)
// বদলালে বা মুছলে হোয়াটসঅ্যাপ কানেকশন চালু হবে না।
// ══════════════════════════════════════════════
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const CREDIT = "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐";
const CREDIT_HASH = "8f74924e81a157abaf089d90717e48a4949617a7379d20a2df567cb0ab0dad81";

const sha = (s) =>
  crypto.createHash("sha256").update(String(s == null ? "" : s).normalize("NFC")).digest("hex");

const ROOT = path.join(__dirname, "..", "..");

function readConfigAuthor() {
  try {
    if (global.config && global.config.Author != null) return global.config.Author;
  } catch (_) {}
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8")).Author;
  } catch (_) {
    return null;
  }
}

function readBotCmdCredits() {
  // Linux-এ ফাইলের নাম case-sensitive, তাই দুটো নামই দেখা হচ্ছে
  for (const name of ["Bot.js", "bot.js"]) {
    try {
      const src = fs.readFileSync(path.join(ROOT, "Script", "commands", name), "utf8");
      const m = src.match(/credits\s*:\s*"([^"]*)"/);
      if (m) return m[1];
    } catch (_) {}
  }
  return null;
}

/** @returns {{ok:boolean, bad:string[]}} */
function verify() {
  const bad = [];
  if (sha(CREDIT) !== CREDIT_HASH) bad.push("includes/whatsapp/credit.js (CREDIT)");
  if (sha(readConfigAuthor()) !== CREDIT_HASH) bad.push("config.json (Author)");
  if (sha(readBotCmdCredits()) !== CREDIT_HASH) bad.push("Script/commands/Bot.js (credits)");
  return { ok: bad.length === 0, bad };
}

module.exports = { CREDIT, CREDIT_HASH, verify, sha };
