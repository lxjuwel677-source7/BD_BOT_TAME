// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const E = require("../../includes/lib/economy");
const W = require("../../includes/lib/wautil");

module.exports.config = {
  name: "pay",
  aliases: ["transfer"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "অন্য কাউকে কয়েন পাঠান",
  commandCategory: "economy",
  usages: "@মেনশন <পরিমাণ>  (অথবা রিপ্লাই করে: pay <পরিমাণ>)",
  cooldowns: 5
};

module.exports.run = async function ({ api, event, args, Currencies }) {
  const { threadID, messageID, senderID } = event;
  const target = W.targetsOf(event, args)[0];
  if (!target) return api.sendMessage("❌ কাকে পাঠাবেন? মেনশন করুন বা রিপ্লাই দিন।\nউদাহরণ: pay @জন 500", threadID, messageID);
  if (String(target) === String(senderID)) return api.sendMessage("❌ নিজেকে কয়েন পাঠানো যায় না।", threadID, messageID);

  // পরিমাণ = শেষের সংখ্যা; UID দিয়ে টার্গেট দিলে সেই UID বাদ
  const viaMentionOrReply = !!(event.messageReply || (event.mentions && Object.keys(event.mentions).length));
  const pool = args.filter((a) => /^\d[\d,]*(\.\d+)?[km]?$/i.test(a) && (viaMentionOrReply || a !== target));
  const numArg = pool[pool.length - 1];
  const bal = await E.balance(Currencies, senderID);
  const p = E.parseBet(numArg, bal, { min: 1, max: 100000000 });
  if (!p.ok) return api.sendMessage("❌ " + p.err, threadID, messageID);

  await E.add(Currencies, senderID, -p.bet);
  await E.add(Currencies, target, p.bet);
  const tag = "@" + "u";
  return api.sendMessage(
    { body: `✅ ${E.fmt(p.bet)} কয়েন পাঠানো হয়েছে ${tag} কে\n👛 আপনার নতুন ব্যালেন্স: ${E.fmt(bal - p.bet)}`, mentions: [{ tag, id: target }] },
    threadID, messageID
  );
};
