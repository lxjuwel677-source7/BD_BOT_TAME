// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const TS = require("../../includes/lib/threadStore");
const W = require("../../includes/lib/wautil");

module.exports.config = {
  name: "warn",
  aliases: ["warning"],
  version: "1.0.0",
  hasPermssion: 1,
  credits: "MR JUWEL",
  description: "মেম্বারকে সতর্ক করুন — লিমিট (ডিফল্ট ৩) পূর্ণ হলে অটো কিক",
  commandCategory: "group",
  usages: "@মেনশন [কারণ] | list | check @মেনশন | remove @মেনশন | clear @মেনশন | limit <সংখ্যা>",
  cooldowns: 3
};

const DEFAULT_LIMIT = 3;

module.exports.run = async function ({ api, event, args, Threads }) {
  const { threadID, messageID, senderID } = event;
  const P = (global.config && global.config.PREFIX) || ".";
  const sub = String(args[0] || "").toLowerCase();
  const data = await TS.get(Threads, threadID);
  const limit = Number(data.warnLimit) || DEFAULT_LIMIT;
  const targets = W.targetsOf(event, args);

  // ── সেটিং: লিমিট ──
  if (sub === "limit") {
    const n = parseInt(args[1], 10);
    if (!(n >= 1 && n <= 20)) return api.sendMessage(`বর্তমান লিমিট: ${limit}\nবদলাতে: ${P}warn limit <১-২০>`, threadID, messageID);
    await TS.update(Threads, threadID, (d) => { d.warnLimit = n; });
    return api.sendMessage(`✅ এখন থেকে ${n}টা warn হলে অটো কিক হবে।`, threadID, messageID);
  }

  // ── লিস্ট ──
  if (sub === "list" || (sub === "check" && !targets.length)) {
    const warns = data.warns || {};
    const rows = Object.entries(warns).filter(([, v]) => v && v.length);
    if (!rows.length) return api.sendMessage("✅ এই গ্রুপে কারো warn নেই।", threadID, messageID);
    const lines = [];
    for (const [uid, v] of rows.slice(0, 20)) lines.push(`• ${await W.nameOf(api, uid)} — ${v.length}/${limit}`);
    return api.sendMessage(`⚠️ Warn তালিকা:\n${lines.join("\n")}`, threadID, messageID);
  }

  // ── একজনের warn দেখা ──
  if (sub === "check") {
    const uid = targets[0];
    const v = ((data.warns || {})[uid]) || [];
    const body = v.length
      ? `⚠️ ${await W.nameOf(api, uid)} — ${v.length}/${limit} warn\n` + v.map((w, i) => `${i + 1}. ${w.reason || "কারণ নেই"}`).join("\n")
      : `✅ ${await W.nameOf(api, uid)}-এর কোনো warn নেই।`;
    return api.sendMessage(body, threadID, messageID);
  }

  // ── remove / clear ──
  if (sub === "remove" || sub === "clear" || sub === "reset" || sub === "unwarn") {
    if (!targets.length) return api.sendMessage(`কার warn সরাবেন? মেনশন/রিপ্লাই দিন।\n${P}warn ${sub} @জন`, threadID, messageID);
    const uid = targets[0];
    let left = 0;
    await TS.update(Threads, threadID, (d) => {
      d.warns = d.warns || {};
      const v = d.warns[uid] || [];
      if (sub === "remove" || sub === "unwarn") v.pop(); else v.length = 0;
      d.warns[uid] = v;
      left = v.length;
    });
    return api.sendMessage(`✅ ${await W.nameOf(api, uid)}-এর warn এখন ${left}/${limit}`, threadID, messageID);
  }

  // ── নতুন warn ──
  if (!targets.length) {
    return api.sendMessage(
      `⚠️ ব্যবহার:\n• ${P}warn @জন কারণ\n• (রিপ্লাই করে) ${P}warn কারণ\n• ${P}warn list | check @জন | remove @জন | clear @জন | limit <n>`,
      threadID, messageID
    );
  }
  const uid = targets[0];
  const prot = W.protectedIds(api);
  if (prot.has(uid)) return api.sendMessage("🛡️ বট/বট-অ্যাডমিনকে warn করা যায় না।", threadID, messageID);
  const gAdmins = await W.groupAdminIds(api, threadID);
  if (gAdmins && gAdmins.includes(uid)) return api.sendMessage("🛡️ গ্রুপ অ্যাডমিনকে warn করা যায় না।", threadID, messageID);

  // কারণ = মেনশন/UID/@ বাদে বাকি লেখা
  const reason = args.filter((a) => !a.startsWith("@") && !/^\d{8,}$/.test(a)).join(" ").trim().slice(0, 100) || "কারণ উল্লেখ নেই";
  let count = 0;
  await TS.update(Threads, threadID, (d) => {
    d.warns = d.warns || {};
    d.warns[uid] = d.warns[uid] || [];
    d.warns[uid].push({ reason, by: String(senderID), at: Date.now() });
    count = d.warns[uid].length;
  });

  const tag = "@u";
  const mentions = [{ tag, id: uid }];
  if (count < limit) {
    return api.sendMessage({ body: `⚠️ ${tag} আপনাকে warn করা হলো (${count}/${limit})\n📝 কারণ: ${reason}\n${limit - count}টা warn পূর্ণ হলে গ্রুপ থেকে কিক হবেন।`, mentions }, threadID, messageID);
  }

  // লিমিট পূর্ণ → কিক
  if (!(await W.botIsAdmin(api, threadID))) {
    return api.sendMessage({ body: `🚫 ${tag} এর warn ${count}/${limit} পূর্ণ হয়েছে, কিন্তু আমি গ্রুপ অ্যাডমিন নই বলে কিক করতে পারছি না।\nআমাকে অ্যাডমিন বানান।`, mentions }, threadID, messageID);
  }
  try {
    await api.removeUserFromGroup(uid, threadID);
    await TS.update(Threads, threadID, (d) => { if (d.warns) delete d.warns[uid]; });
    return api.sendMessage(`🚫 ${await W.nameOf(api, uid)} ${count}টা warn পূর্ণ করায় গ্রুপ থেকে কিক হয়েছেন।`, threadID, messageID);
  } catch (e) {
    return api.sendMessage({ body: `⚠️ ${tag} কে কিক করা যায়নি: ${(e && e.message) || e}`, mentions }, threadID, messageID);
  }
};
