"use strict";
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.5.0
// Project : 🤖 MR JUWEL Telegram Bot — Made by MR JUWEL (বিডি বট টিম / BD Bot Team)
/** canvas-এর জন্য ফন্ট (সার্ভারে ফন্ট না থাকলে ছবির লেখা ভাঙা আসত) + সুন্দর ফন্টের হেল্পার */
const path = require("path");
const DIR = path.join(__dirname, "..", "assets", "fonts");
let done = false;
function register(canvas) {
  if (done || !canvas || !canvas.registerFont) return;
  done = true;
  try {
    canvas.registerFont(path.join(DIR, "DejaVuSansMono.ttf"), { family: "JuwelMono" });
    canvas.registerFont(path.join(DIR, "DejaVuSansMono-Bold.ttf"), { family: "JuwelMono", weight: "bold" });
    canvas.registerFont(path.join(DIR, "DejaVuSans.ttf"), { family: "JuwelSans" });
    canvas.registerFont(path.join(DIR, "DejaVuSans-Bold.ttf"), { family: "JuwelSans", weight: "bold" });
  } catch (e) { console.log("[fonts]", e.message); }
}
// 𝗦𝗮𝗻𝘀 𝗕𝗼𝗹𝗱 ইংরেজি ফন্ট
const fancy = (t) => String(t).replace(/[A-Za-z0-9]/g, (c) => {
  const k = c.charCodeAt(0);
  if (k >= 65 && k <= 90) return String.fromCodePoint(0x1d5d4 + k - 65);
  if (k >= 97 && k <= 122) return String.fromCodePoint(0x1d5ee + k - 97);
  return String.fromCodePoint(0x1d7ec + k - 48);
});
const host = () => {
  const e = process.env;
  return e.GITHUB_ACTIONS ? "GitHub Actions" : e.RENDER || e.RENDER_SERVICE_ID ? "Render" : e.RAILWAY_ENVIRONMENT || e.RAILWAY_PROJECT_ID ? "Railway" : e.REPL_ID ? "Replit" : e.KOYEB_APP_NAME ? "Koyeb" : e.FLY_APP_NAME ? "Fly.io" : "Server";
};
const up = (sec) => { sec = Math.floor(sec); return `${Math.floor(sec / 86400)}d ${Math.floor((sec % 86400) / 3600)}h ${Math.floor((sec % 3600) / 60)}m ${sec % 60}s`; };
module.exports = { register, fancy, host, up };
