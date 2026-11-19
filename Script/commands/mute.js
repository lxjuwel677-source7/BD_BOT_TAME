// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const TS = require("../../includes/lib/threadStore");
const W = require("../../includes/lib/wautil");

module.exports.config = {
  name: "mute",
  aliases: ["unmute", "mutelist"],
  version: "1.0.0",
  hasPermssion: 1,
  credits: "MR JUWEL",
  description: "মেম্বারকে মিউট করুন — তার মেসেজ বট ডিলিট করে দেবে (বট গ্রুপ অ্যাডমিন হতে হবে)",
  commandCategory: "group",
  usages: "@মেনশন [মিনিট] | off @মেনশন | list",
  cooldowns: 3
};

const MAX_MIN = 60 * 24 * 30;

const activeMutes = (d) => {
  const now = Date.now();
  return Object.entries(d.mutes || {}).filter(([, until]) => until === 0 || until > now);
};

// ── প্রতিটা মেসেজে চেক: মিউট করা মেম্বার হলে ডিলিট ──
module.exports.handleEvent = async function ({ api, event, Threads }) {
  try {
    if (event.type !== "message" && event.type !== "message_reply") return;
    if (!event.isGroup) return;
    const uid = String(event.senderID);
    const data = await TS.get(Threads, event.threadID);
    const mutes = data.mutes;
    if (!mutes || mutes[uid] === undefined) return;
    const until = mutes[uid];
    if (until !== 0 && until <= Date.now()) {
      // মেয়াদ শেষ — লিস্ট থেকে সরানো
      TS.update(Threads, event.threadID, (d) => { if (d.mutes) delete d.mutes[uid]; }).catch(() => {});
      return;
    }
    await api.unsendMessage(event.messageID);
  } catch (_) {}
};

module.exports.run = async function ({ api, event, args, Threads }) {
  const { threadID, messageID, body } = event;
  const P = (global.config && global.config.PREFIX) || ".";
  const used = String((body || "").trim().split(/\s+/)[0] || "").replace(/^[^\w\u0980-\u09FF]+/, "").toLowerCase();
  const sub = String(args[0] || "").toLowerCase();
  const wantOff = used === "unmute" || ["off", "remove", "un"].includes(sub);
  const wantList = used === "mutelist" || sub === "list";
  const data = await TS.get(Threads, threadID);

  if (wantList) {
    const rows = activeMutes(data);
    if (!rows.length) return api.sendMessage("✅ এখন কেউ মিউট নেই।", threadID, messageID);
    const lines = [];
    for (const [uid, until] of rows) {
      const left = until === 0 ? "স্থায়ী" : Math.ceil((until - Date.now()) / 60000) + " মিনিট বাকি";
      lines.push(`• ${await W.nameOf(api, uid)} — ${left}`);
    }
    return api.sendMessage(`🔇 মিউট তালিকা:\n${lines.join("\n")}`, threadID, messageID);
  }

  const targets = W.targetsOf(event, args);
  if (!targets.length) {
    return api.sendMessage(`🔇 ব্যবহার:\n• ${P}mute @জন 30  (৩০ মিনিট; সময় না দিলে স্থায়ী)\n• ${P}unmute @জন\n• ${P}mute list`, threadID, messageID);
  }

  if (wantOff) {
    const uid = targets[0];
    await TS.update(Threads, threadID, (d) => { if (d.mutes) delete d.mutes[uid]; });
    return api.sendMessage(`🔊 ${await W.nameOf(api, uid)} এখন আনমিউট।`, threadID, messageID);
  }

  const uid = targets[0];
  if (W.protectedIds(api).has(uid)) return api.sendMessage("🛡️ বট/বট-অ্যাডমিনকে মিউট করা যায় না।", threadID, messageID);
  const gAdmins = await W.groupAdminIds(api, threadID);
  if (gAdmins && gAdmins.includes(uid)) return api.sendMessage("🛡️ গ্রুপ অ্যাডমিনকে মিউট করা যায় না।", threadID, messageID);

  // মিনিট = মেনশন/UID/@ বাদে প্রথম ছোট সংখ্যা
  const minArg = args.find((a) => /^\d{1,6}$/.test(a));
  const minutes = minArg ? Math.min(parseInt(minArg, 10), MAX_MIN) : 0;
  const until = minutes > 0 ? Date.now() + minutes * 60000 : 0;
  await TS.update(Threads, threadID, (d) => { d.mutes = d.mutes || {}; d.mutes[uid] = until; });

  let note = "";
  if (!(await W.botIsAdmin(api, threadID))) note = "\n⚠️ আমি গ্রুপ অ্যাডমিন নই — অ্যাডমিন না বানালে মেসেজ ডিলিট হবে না।";
  const tag = "@u";
  return api.sendMessage({ body: `🔇 ${tag} কে মিউট করা হয়েছে (${minutes ? minutes + " মিনিট" : "স্থায়ীভাবে"})।\nএখন থেকে তার মেসেজ ডিলিট হবে।${note}`, mentions: [{ tag, id: uid }] }, threadID, messageID);
};
