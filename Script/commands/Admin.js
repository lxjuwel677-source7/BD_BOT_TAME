const fs = require("fs-extra");
const moment = require("moment-timezone");

module.exports.config = {
  name: "admin",
  version: "2.3.0",
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "Show Owner Info as Text",
  commandCategory: "info",
  usages: "admin",
  cooldowns: 5
};

const COOLDOWN_TIME = 60 * 60 * 1000; // ১ ঘন্টা
const DELETE_AFTER = 60 * 1000; // ১ মিনিট
const CACHE_DIR = __dirname + "/cache";
const COOLDOWN_FILE = CACHE_DIR + "/admin_cooldown.json";

// A-Z, a-z, 0-9 -> Mathematical Bold
function bold(text) {
  return Array.from(text).map(ch => {
    const c = ch.codePointAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(0x1D400 + (c - 65));
    if (c >= 97 && c <= 122) return String.fromCodePoint(0x1D41A + (c - 97));
    if (c >= 48 && c <= 57) return String.fromCodePoint(0x1D7CE + (c - 48));
    return ch;
  }).join("");
}

// মেসেজ পাঠিয়ে ১ মিনিট পর ডিলিট করে
function sendAndDelete(api, event, body) {
  return api.sendMessage(
    body,
    event.threadID,
    (err, info) => {
      if (err || !info) return;
      setTimeout(() => api.unsendMessage(info.messageID), DELETE_AFTER);
    },
    event.messageID
  );
}

module.exports.run = async function ({ api, event }) {
  const userID = String(event.senderID);
  fs.ensureDirSync(CACHE_DIR);

  let cooldownData = {};
  try {
    cooldownData = fs.readJsonSync(COOLDOWN_FILE);
  } catch (e) {}

  const now = Date.now();
  const remaining = (cooldownData[userID] || 0) + COOLDOWN_TIME - now;

  if (remaining > 0) {
    const totalSec = Math.ceil(remaining / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return sendAndDelete(
      api,
      event,
      `⏳ ${min} মিনিট ${sec} সেকেন্ড পরে আবার চেষ্টা করো।`
    );
  }

  cooldownData[userID] = now;
  fs.writeJsonSync(COOLDOWN_FILE, cooldownData);

  const time = moment().tz("Asia/Dhaka").format("hh:mm:ss A • DD/MM/YYYY");

  const design = `👑 ${bold("KING_JUWEL")} 👑
━━━━━━━━━━━━━━
👤 ${bold("IDENTITY")}
🧑 Name ➺ ${bold("JUWEL")}
🎭 Nick ➺ ${bold("MR JUWEL")}
🚹 Gender ➺ ${bold("MALE")}
🎂 Age ➺ ${bold("22+")}
🎈 Birthday ➺ ${bold("APRIL 24")}
🩸 Blood ➺ ${bold("A+")}
📏 Height ➺ ${bold('5"6')}
⚖️ Weight ➺ ${bold("54+")}
🕌 Religion ➺ ${bold("ISLAM")}
🏡 Address ➺ ${bold("RANGPUR")}
━━━━━━━━━━━━━━
💫 ${bold("ATTITUDE")}
😈 Attitude ➺ ${bold("KING")}
🎮 FreeFire ➺ ${bold("LOVER")}
📚 Study ➺ ${bold("OFF")}
💼 Work ➺ ${bold("CONTRACTION")}
❤️ Relation ➺ ${bold("SINGLE")}
━━━━━━━━━━━━━━
🌐 ${bold("CONTACT")}
📘 Messenger ➺ mrjuwel444
📱 WhatsApp ➺ +8801943488192
📸 Instagram ➺ mrjuwel_2025
🎵 TikTok ➺ mrjuwel2025
✈️ Telegram ➺ mrjuwel2025
📧 Email ➺ mrjuwel315@gmail.com
━━━━━━━━━━━━━━
🕒 ${bold(time)}
👑 ${bold("POWERED BY JUWEL")} 👑`;

  return sendAndDelete(api, event, design);
};
