// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const E = require("../../includes/lib/economy");

module.exports.config = {
  name: "dice",
  aliases: ["ludoo", "roll"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "ডাইস গেম — ১-৬ এর একটা সংখ্যা আন্দাজ করুন, মিললে ৬x",
  commandCategory: "game",
  usages: "<১-৬> <বাজি | all>",
  cooldowns: 4
};

module.exports.run = async function ({ api, event, args, Currencies }) {
  const { threadID, messageID, senderID } = event;
  const guess = parseInt(args[0], 10);
  if (!(guess >= 1 && guess <= 6)) return api.sendMessage("🎲 ব্যবহার: dice <১-৬> <বাজি>\nউদাহরণ: dice 4 300", threadID, messageID);

  const bal = await E.balance(Currencies, senderID);
  const p = E.parseBet(args[1], bal);
  if (!p.ok) return api.sendMessage("❌ " + p.err, threadID, messageID);

  const roll = E.rand(1, 6);
  const win = roll === guess;
  const delta = win ? p.bet * 5 : -p.bet;
  const nb = await E.add(Currencies, senderID, delta);
  return api.sendMessage(
    `🎲 ডাইস পড়েছে: ${roll} (আপনার আন্দাজ: ${guess})\n${win ? "🎉 মিলেছে! +" : "😢 মেলেনি -"}${E.fmt(Math.abs(delta))} কয়েন\n👛 ব্যালেন্স: ${E.fmt(nb)}`,
    threadID, messageID
  );
};
