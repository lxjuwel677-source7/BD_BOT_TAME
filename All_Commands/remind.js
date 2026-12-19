// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.6.0
// Project : 🤖 MR JUWEL Telegram Bot
const fs = require("fs"), path = require("path");
const U = require("../MR_JUWEL/tgutil");
module.exports.config = { name: "remind", version: "5.6.0", hasPermssion: 0, credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐", description: "সময় হলে বট মনে করিয়ে দেবে (রিস্টার্টের পরেও থাকে)", commandCategory: "tools", usages: "10m কাজের নাম | list | clear", cooldowns: 3 };
const FILE = path.join(__dirname, "..", "data", "reminders.json");
let list = [];
try { list = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (_) {}
const save = () => { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(list)); } catch (_) {} };
const MAXMS = 2 ** 31 - 1;
function arm(r) {
  const wait = Math.max(0, r.at - Date.now());
  const t = setTimeout(() => {
    if (r.at - Date.now() > 1000) return arm(r);
    const api = global.client && global.client.api;
    list = list.filter((x) => x.id !== r.id); save();
    if (api) api.sendMessage("⏰ রিমাইন্ডার!\n👤 " + r.name + "\n📝 " + r.text, r.tid, r.mid || undefined).catch(() => {});
  }, Math.min(wait, MAXMS));
  if (t.unref) t.unref();
}
setTimeout(() => list.forEach(arm), 3000).unref();
module.exports.run = async ({ api, event, args }) => {
  const { threadID, messageID, senderID } = event;
  const sub = (args[0] || "").toLowerCase();
  const mine = list.filter((r) => r.uid === String(senderID) && r.tid === String(threadID));
  if (sub === "list") return api.sendMessage(mine.length ? "⏰ আপনার রিমাইন্ডার\n" + mine.map((r, i) => (i + 1) + ". " + new Date(r.at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", hour12: true }) + " — " + r.text).join("\n") : "কোনো রিমাইন্ডার নেই।", threadID, messageID);
  if (sub === "clear") { list = list.filter((r) => !mine.includes(r)); save(); return api.sendMessage("🗑 সব রিমাইন্ডার মুছে ফেলা হয়েছে।", threadID, messageID); }
  const sec = U.parseDuration(args[0]);
  const text = args.slice(1).join(" ").trim() || (event.messageReply && event.messageReply.body) || "";
  if (!sec || !text) return api.sendMessage("⏰ ব্যবহার: remind 10m পানি খাও\n(s=সেকেন্ড, m=মিনিট, h=ঘণ্টা, d=দিন) • remind list • remind clear", threadID, messageID);
  if (sec > 30 * 86400) return api.sendMessage("❌ সর্বোচ্চ ৩০ দিন।", threadID, messageID);
  if (mine.length >= 20) return api.sendMessage("❌ একসাথে সর্বোচ্চ ২০টা রিমাইন্ডার।", threadID, messageID);
  const r = { id: Date.now() + Math.random(), uid: String(senderID), tid: String(threadID), mid: messageID, name: event.senderName || "ইউজার", text: text.slice(0, 500), at: Date.now() + sec * 1000 };
  list.push(r); save(); arm(r);
  return api.sendMessage("✅ ঠিক আছে! " + U.fmtDur(sec) + " পরে মনে করিয়ে দেব।", threadID, messageID);
};
