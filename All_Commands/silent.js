// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.5.0
// Project : 🤖 MR JUWEL Telegram Bot — Made by MR JUWEL (বিডি বট টিম / BD Bot Team)
const silent = require("../includes/silent");
module.exports.config = {
  name: "silent",
  version: "5.5.0",
  hasPermssion: 2,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "Silent Mode: এই গ্রুপে বট বন্ধের মতো — শুধু বট-অ্যাডমিনের কমান্ড কাজ করবে",
  commandCategory: "Admin",
  usages: "on / off / status",
  cooldowns: 2
};
module.exports.run = async function ({ api, event, args }) {
  const { threadID, messageID, senderID } = event;
  const reply = (m) => silent.runAsAdmin(() => api.sendMessage(m, threadID, messageID));
  if (!silent.isAdmin(senderID)) return reply("⛔ শুধু বট অ্যাডমিন এই কমান্ড ব্যবহার করতে পারবে।");
  const mode = String(args[0] || "").toLowerCase();
  if (mode === "on") {
    if (silent.isActive(threadID)) return reply("⚠️ এই গ্রুপে Silent Mode আগে থেকেই চালু আছে।");
    silent.set(threadID, true, senderID);
    return reply("🔇 এই গ্রুপে Silent Mode চালু!\n━━━━━━━━━━━━━━━━━━\nএখন এই গ্রুপে বট বন্ধের মতো — সাধারণ মেম্বারের কমান্ড, অটো-রিপ্লাই, জয়েন/লিভ, রিঅ্যাকশন কিছুই কাজ করবে না।\nশুধু বট অ্যাডমিনের সবকিছু কাজ করবে।\nবন্ধ করতে: silent off");
  }
  if (mode === "off") {
    if (!silent.isActive(threadID)) return reply("⚠️ এই গ্রুপে Silent Mode আগে থেকেই বন্ধ আছে।");
    silent.set(threadID, false, senderID);
    return reply("🔊 এই গ্রুপে Silent Mode বন্ধ! বট আবার স্বাভাবিকভাবে কাজ করছে।");
  }
  return reply((silent.isActive(threadID) ? "🔇 এই গ্রুপে Silent Mode: চালু" : "🔊 এই গ্রুপে Silent Mode: বন্ধ") + "\n\nব্যবহার: silent on | silent off | silent status");
};
