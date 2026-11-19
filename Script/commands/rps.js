// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const E = require("../../includes/lib/economy");

module.exports.config = {
  name: "rps",
  aliases: ["janken"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "পাথর-কাগজ-কাঁচি বটের সাথে খেলুন (জিতলে ২x, ড্র হলে কিছু যায় না)",
  commandCategory: "game",
  usages: "<rock|paper|scissors> <বাজি | all>",
  cooldowns: 4
};

const MAP = {
  rock: "rock", r: "rock", "পাথর": "rock", "✊": "rock",
  paper: "paper", p: "paper", "কাগজ": "paper", "✋": "paper",
  scissors: "scissors", s: "scissors", "কাঁচি": "scissors", "✌️": "scissors", "✌": "scissors"
};
const EMO = { rock: "✊ পাথর", paper: "✋ কাগজ", scissors: "✌️ কাঁচি" };
const BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };

module.exports.run = async function ({ api, event, args, Currencies }) {
  const { threadID, messageID, senderID } = event;
  const me = MAP[String(args[0] || "").toLowerCase()];
  if (!me) return api.sendMessage("✊✋✌️ ব্যবহার: rps <rock|paper|scissors> <বাজি>\nউদাহরণ: rps rock 200", threadID, messageID);

  const bal = await E.balance(Currencies, senderID);
  const p = E.parseBet(args[1], bal);
  if (!p.ok) return api.sendMessage("❌ " + p.err, threadID, messageID);

  const bot = E.pick(["rock", "paper", "scissors"]);
  let delta = 0, text = "🤝 ড্র — কিছু যায়নি";
  if (BEATS[me] === bot) { delta = p.bet; text = `🎉 জিতেছেন +${E.fmt(p.bet)} কয়েন`; }
  else if (BEATS[bot] === me) { delta = -p.bet; text = `😢 হারিয়েছেন -${E.fmt(p.bet)} কয়েন`; }
  const nb = delta ? await E.add(Currencies, senderID, delta) : bal;
  return api.sendMessage(`আপনি: ${EMO[me]}\nবট: ${EMO[bot]}\n${text}\n👛 ব্যালেন্স: ${E.fmt(nb)}`, threadID, messageID);
};
