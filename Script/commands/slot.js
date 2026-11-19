// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const E = require("../../includes/lib/economy");

module.exports.config = {
  name: "slot",
  aliases: ["slots"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "স্লট মেশিন — তিনটা মিললে ৫x (💎 হলে ১০x), দুটো মিললে ০.৫x লাভ",
  commandCategory: "game",
  usages: "<বাজি | all>",
  cooldowns: 4
};

const REELS = ["🍒", "🍋", "🍇", "🔔", "💎", "7️⃣"];

module.exports.run = async function ({ api, event, args, Currencies }) {
  const { threadID, messageID, senderID } = event;
  const bal = await E.balance(Currencies, senderID);
  const p = E.parseBet(args[0], bal);
  if (!p.ok) return api.sendMessage("🎰 ব্যবহার: slot <বাজি>\n❌ " + p.err, threadID, messageID);

  const r = [E.pick(REELS), E.pick(REELS), E.pick(REELS)];
  let mult = -1, text = "😢 হারলেন";
  if (r[0] === r[1] && r[1] === r[2]) { mult = r[0] === "💎" ? 10 : 5; text = r[0] === "💎" ? "💎 JACKPOT!" : "🎉 তিনটাই মিলেছে!"; }
  else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) { mult = 0.5; text = "🙂 দুটো মিলেছে"; }

  const delta = mult < 0 ? -p.bet : Math.floor(p.bet * mult);
  const nb = await E.add(Currencies, senderID, delta);
  return api.sendMessage(
    `🎰 [ ${r.join(" | ")} ]\n${text}\n${delta >= 0 ? "➕ জিতেছেন" : "➖ হারিয়েছেন"}: ${E.fmt(Math.abs(delta))} কয়েন\n👛 ব্যালেন্স: ${E.fmt(nb)}`,
    threadID, messageID
  );
};
