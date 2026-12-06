// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.6.0
// Project : 🤖 MR JUWEL Telegram Bot
// কীওয়ার্ড অটো-রিপ্লাই: filter add <কীওয়ার্ড> | <উত্তর> , filter del <কীওয়ার্ড>, filter list
module.exports.config = { name: "filter", version: "5.6.0", hasPermssion: 1, credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐", description: "কীওয়ার্ড লিখলে বট নিজে উত্তর দেবে (গ্রুপ-অ্যাডমিন)", commandCategory: "group", usages: "add <কীওয়ার্ড> | <উত্তর>  /  del <কীওয়ার্ড>  /  list", cooldowns: 3 };
module.exports.run = async ({ api, event, args, Threads }) => {
  const { threadID, messageID } = event;
  if (!event.isGroup) return api.sendMessage("❌ এটা শুধু গ্রুপে চলে।", threadID, messageID);
  const d = (await Threads.getData(threadID)) || {};
  const f = Object.assign({}, d.filters || {});
  const sub = (args[0] || "").toLowerCase();
  if (sub === "add") {
    const raw = args.slice(1).join(" ");
    const i = raw.indexOf("|");
    let key = (i > -1 ? raw.slice(0, i) : raw).trim().toLowerCase();
    let val = i > -1 ? raw.slice(i + 1).trim() : ((event.messageReply && event.messageReply.body) || "");
    if (!key || !val) return api.sendMessage("✍️ filter add হ্যালো | স্বাগতম!\nঅথবা উত্তর-লেখায় রিপ্লাই দিয়ে: filter add হ্যালো", threadID, messageID);
    if (Object.keys(f).length >= 100) return api.sendMessage("❌ সর্বোচ্চ ১০০টা ফিল্টার রাখা যায়।", threadID, messageID);
    f[key] = val; await Threads.setData(threadID, { filters: f });
    return api.sendMessage("✅ ফিল্টার যোগ হয়েছে: " + key, threadID, messageID);
  }
  if (sub === "del" || sub === "remove") {
    const key = args.slice(1).join(" ").trim().toLowerCase();
    if (!f[key]) return api.sendMessage("❌ এই কীওয়ার্ড নেই।", threadID, messageID);
    delete f[key]; await Threads.setData(threadID, { filters: f });
    return api.sendMessage("🗑 ফিল্টার মুছে ফেলা হয়েছে: " + key, threadID, messageID);
  }
  if (sub === "list") {
    const k = Object.keys(f);
    return api.sendMessage(k.length ? "🔎 ফিল্টার তালিকা (" + k.length + ")\n" + k.map((x, n) => (n + 1) + ". " + x).join("\n") : "কোনো ফিল্টার নেই।", threadID, messageID);
  }
  return api.sendMessage("🔎 ফিল্টার\n• filter add <কীওয়ার্ড> | <উত্তর>\n• filter del <কীওয়ার্ড>\n• filter list", threadID, messageID);
};
const last = new Map();
module.exports.handleEvent = async ({ api, event, Threads }) => {
  if (!event.isGroup || !event.body) return;
  const d = (await Threads.getData(event.threadID)) || {};
  const f = d.filters; if (!f) return;
  const text = event.body.trim().toLowerCase();
  const hit = f[text] !== undefined ? text : Object.keys(f).find((k) => k.length > 2 && text.includes(k));
  if (hit === undefined) return;
  const key = event.threadID + ":" + hit;
  if (Date.now() - (last.get(key) || 0) < 8000) return;
  last.set(key, Date.now());
  api.sendMessage(f[hit], event.threadID, event.messageID);
};
