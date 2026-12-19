// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.6.0
// Project : 🤖 MR JUWEL Telegram Bot
const U = require("../MR_JUWEL/tgutil");
module.exports.config = { name: "kick", version: "5.6.0", hasPermssion: 1, credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐", description: "কিক (বের করে দিন) (গ্রুপ-অ্যাডমিন)", commandCategory: "group", usages: "[reply|@mention|id]", cooldowns: 3 };
module.exports.run = async ({ api, event, args }) => {
  if (!event.isGroup) return api.sendMessage("❌ এটা শুধু গ্রুপে চলে।", event.threadID, event.messageID);
  const uid = U.resolveTarget(event, args);
  if (!uid) return api.sendMessage("↩️ যার উপর চালাবেন তার মেসেজে রিপ্লাই দিন, মেনশন করুন বা আইডি দিন।", event.threadID, event.messageID);
  if ((global.config.ADMINBOT || []).includes(String(uid)) || String(uid) === String(api.getCurrentUserID())) return api.sendMessage("❌ এটা করা যাবে না।", event.threadID, event.messageID);
  try { await api.telegram("banChatMember", { chat_id: event.threadID, user_id: Number(uid) }); await api.telegram("unbanChatMember", { chat_id: event.threadID, user_id: Number(uid), only_if_banned: true }); api.sendMessage("👢 কিক করা হয়েছে (সে চাইলে আবার জয়েন করতে পারবে)।", event.threadID, event.messageID); } catch (e) { api.sendMessage("❌ পারিনি — বটকে অ্যাডমিন (Ban users) করুন; অ্যাডমিনের উপর চলে না।", event.threadID, event.messageID); }
};
