// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.6.0
// Project : 🤖 MR JUWEL Telegram Bot
const fs = require("fs"), path = require("path");
module.exports.config = { name: "backup", version: "5.6.0", hasPermssion: 2, credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐", description: "বটের ডেটা (db.json) ব্যাকআপ ফাইল আকারে ইনবক্সে পাঠায় (শুধু বট অ্যাডমিন)", commandCategory: "admin", usages: "", cooldowns: 10 };
module.exports.run = async ({ api, event }) => {
  const f = path.join(__dirname, "..", "data", "db.json");
  if (!fs.existsSync(f)) return api.sendMessage("❌ ডেটা ফাইল এখনো তৈরি হয়নি।", event.threadID, event.messageID);
  const tmp = path.join(__dirname, "..", "data", "backup-" + new Date().toISOString().slice(0, 10) + ".json");
  fs.copyFileSync(f, tmp);
  try {
    await api.sendMessage({ body: "💾 MR JUWEL BOT — ব্যাকআপ\nরিস্টোর করতে এই ফাইলটা নতুন হোস্টের data/db.json নামে রাখুন।\n📅 " + new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }), attachment: fs.createReadStream(tmp) }, event.threadID);
  } finally { try { fs.unlinkSync(tmp); } catch (_) {} }
};
