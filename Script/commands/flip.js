// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const E = require("../../includes/lib/economy");

module.exports.config = {
  name: "flip",
  aliases: ["coinflip", "toss"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "কয়েন টস — হেড বা টেইল বেছে বাজি ধরুন (জিতলে ২x)",
  commandCategory: "game",
  usages: "<head|tail> <বাজি | all>",
  cooldowns: 4
};

module.exports.run = async function ({ api, event, args, Currencies }) {
  const { threadID, messageID, senderID } = event;
  const side = String(args[0] || "").toLowerCase();
  const isHead = ["head", "heads", "h", "হেড"].includes(side);
  const isTail = ["tail", "tails", "t", "টেইল"].includes(side);
  if (!isHead && !isTail) return api.sendMessage("🪙 ব্যবহার: flip <head|tail> <বাজি>\nউদাহরণ: flip head 500", threadID, messageID);

  const bal = await E.balance(Currencies, senderID);
  const p = E.parseBet(args[1], bal);
  if (!p.ok) return api.sendMessage("❌ " + p.err, threadID, messageID);

  const resHead = Math.random() < 0.5;
  const win = resHead === isHead;
  const nb = await E.add(Currencies, senderID, win ? p.bet : -p.bet);
  return api.sendMessage(
    `🪙 ফলাফল: ${resHead ? "হেড (Head)" : "টেইল (Tail)"}\n${win ? "🎉 জিতেছেন +" : "😢 হারিয়েছেন -"}${E.fmt(p.bet)} কয়েন\n👛 ব্যালেন্স: ${E.fmt(nb)}`,
    threadID, messageID
  );
};
