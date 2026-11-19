// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const E = require("../../includes/lib/economy");
const W = require("../../includes/lib/wautil");

module.exports.config = {
  name: "balance",
  aliases: ["bal", "money", "wallet"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "নিজের বা অন্যের কয়েন ব্যালেন্স দেখুন",
  commandCategory: "economy",
  usages: "[@মেনশন | রিপ্লাই]",
  cooldowns: 3
};

module.exports.run = async function ({ api, event, args, Currencies }) {
  const { threadID, messageID, senderID } = event;
  const target = W.targetsOf(event, args)[0] || String(senderID);
  const bal = await E.balance(Currencies, target);
  const mine = String(target) === String(senderID);
  const name = mine ? "আপনার" : (await W.nameOf(api, target)) + "-এর";
  return api.sendMessage(`👛 ${name} ব্যালেন্স: ${E.fmt(bal)} কয়েন`, threadID, messageID);
};
