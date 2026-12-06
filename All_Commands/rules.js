// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.6.0
// Project : 🤖 MR JUWEL Telegram Bot
module.exports.config = { name: "rules", version: "5.6.0", hasPermssion: 0, credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐", description: "গ্রুপের নিয়ম দেখুন; অ্যাডমিন: rules set <লেখা> | rules clear", commandCategory: "group", usages: "[set <text> | clear]", cooldowns: 3 };
module.exports.run = async ({ api, event, args, Threads }) => {
  const { threadID, messageID, senderID } = event;
  if (!event.isGroup) return api.sendMessage("❌ এটা শুধু গ্রুপে চলে।", threadID, messageID);
  const sub = (args[0] || "").toLowerCase();
  if (sub === "set" || sub === "clear") {
    let ok = (global.config.ADMINBOT || []).includes(String(senderID));
    if (!ok) { try { const m = await api.telegram("getChatMember", { chat_id: threadID, user_id: Number(senderID) }); ok = ["creator", "administrator"].includes(m.status); } catch (_) {} }
    if (!ok) return api.sendMessage("⛔ শুধু গ্রুপ-অ্যাডমিন নিয়ম বদলাতে পারে।", threadID, messageID);
    if (sub === "clear") { await Threads.setData(threadID, { rules: "" }); return api.sendMessage("🗑 নিয়ম মুছে ফেলা হয়েছে।", threadID, messageID); }
    const text = args.slice(1).join(" ").trim() || (event.messageReply && event.messageReply.body) || "";
    if (!text) return api.sendMessage("✍️ লিখুন: rules set <নিয়মগুলো>\nঅথবা কোনো লেখায় রিপ্লাই দিয়ে: rules set", threadID, messageID);
    await Threads.setData(threadID, { rules: text });
    return api.sendMessage("✅ গ্রুপের নিয়ম সেট হয়েছে। দেখতে লিখুন: rules", threadID, messageID);
  }
  const d = (await Threads.getData(threadID)) || {};
  if (!d.rules) return api.sendMessage("📜 এই গ্রুপে এখনো নিয়ম সেট করা নেই।\nঅ্যাডমিন: rules set <নিয়ম>", threadID, messageID);
  return api.sendMessage("📜 গ্রুপের নিয়ম\n━━━━━━━━━━━━━━\n" + d.rules, threadID, messageID);
};
