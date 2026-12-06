// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.6.0
// Project : 🤖 MR JUWEL Telegram Bot
module.exports.config = { name: "antispam", version: "5.6.0", hasPermssion: 1, credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐", description: "ফ্লাড/স্প্যাম করলে অটো মিউট (on/off) — অ্যাডমিন বাদে", commandCategory: "group", usages: "on | off | <সীমা> (ডিফল্ট ৬টা মেসেজ/১০ সেকেন্ড)", cooldowns: 3 };
module.exports.run = async ({ api, event, args, Threads }) => {
  const { threadID, messageID } = event;
  if (!event.isGroup) return api.sendMessage("❌ এটা শুধু গ্রুপে চলে।", threadID, messageID);
  const a = (args[0] || "").toLowerCase();
  const d = (await Threads.getData(threadID)) || {};
  if (a === "on" || a === "off") { await Threads.setData(threadID, { antispam: a === "on" }); return api.sendMessage("🛡 Anti-Spam " + (a === "on" ? "চালু ✅ (বটকে অ্যাডমিন + Restrict members দিন)" : "বন্ধ ❌"), threadID, messageID); }
  if (/^\d+$/.test(a)) { const n = Math.min(30, Math.max(3, Number(a))); await Threads.setData(threadID, { antispamLimit: n }); return api.sendMessage("✅ সীমা: ১০ সেকেন্ডে " + n + "টা মেসেজ", threadID, messageID); }
  return api.sendMessage("🛡 Anti-Spam এখন: " + (d.antispam ? "ON ✅" : "OFF ❌") + " (সীমা " + (d.antispamLimit || 6) + "/১০ সেকেন্ড)\nব্যবহার: antispam on | off | <সংখ্যা>", threadID, messageID);
};
const hist = new Map(), adm = new Map();
async function isAdm(api, tid, uid) {
  const k = tid + ":" + uid, c = adm.get(k);
  if (c && Date.now() - c.t < 300000) return c.v;
  let v = false;
  try { const m = await api.telegram("getChatMember", { chat_id: tid, user_id: Number(uid) }); v = ["creator", "administrator"].includes(m.status); } catch (_) {}
  adm.set(k, { v, t: Date.now() }); return v;
}
module.exports.handleEvent = async ({ api, event, Threads }) => {
  if (!event.isGroup || event.type === "log:subscribe") return;
  const d = (await Threads.getData(event.threadID)) || {};
  if (!d.antispam) return;
  const uid = String(event.senderID), k = event.threadID + ":" + uid, now = Date.now();
  const arr = (hist.get(k) || []).filter((t) => now - t < 10000); arr.push(now); hist.set(k, arr);
  if (arr.length <= (d.antispamLimit || 6)) return;
  hist.set(k, []);
  if ((global.config.ADMINBOT || []).includes(uid) || await isAdm(api, event.threadID, uid)) return;
  try { await api.muteUser(uid, event.threadID, 600); api.sendMessage("🚫 " + (event.senderName || "ইউজার") + " স্প্যাম করায় ১০ মিনিটের জন্য মিউট করা হলো।", event.threadID); } catch (_) {}
};
