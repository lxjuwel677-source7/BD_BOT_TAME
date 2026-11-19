// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const E = require("../../includes/lib/economy");

module.exports.config = {
  name: "work",
  aliases: ["kaj"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "কাজ করে কয়েন আয় করুন (প্রতি ১ ঘণ্টায় একবার)",
  commandCategory: "economy",
  usages: "",
  cooldowns: 3
};

const COOLDOWN = 60 * 60 * 1000;
const JOBS = [
  "রিকশা চালিয়ে", "চায়ের দোকানে কাজ করে", "ফ্রিল্যান্সিং করে", "ক্ষেতে ধান কেটে",
  "অনলাইনে টি-শার্ট বেচে", "মোবাইল সার্ভিসিং করে", "টিউশনি পড়িয়ে", "ডেলিভারি দিয়ে", "মাছ বেচে", "ভিডিও এডিট করে"
];

module.exports.run = async function ({ api, event, Currencies }) {
  const { threadID, messageID, senderID } = event;
  const cur = await E.ensure(Currencies, senderID);
  const data = cur.data || {};
  const now = Date.now();
  const left = COOLDOWN - (now - (data.lastWork || 0));
  if (left > 0) {
    const m = Math.ceil(left / 60000);
    return api.sendMessage(`⏳ আপনি ক্লান্ত! আবার কাজ করতে পারবেন ${m} মিনিট পর।`, threadID, messageID);
  }
  const reward = E.rand(100, 400);
  data.lastWork = now;
  await Currencies.setData(String(senderID), { money: (Number(cur.money) || 0) + reward, data });
  return api.sendMessage(
    `💼 আপনি ${E.pick(JOBS)} ${E.fmt(reward)} কয়েন আয় করেছেন!\n👛 মোট: ${E.fmt((Number(cur.money) || 0) + reward)} কয়েন`,
    threadID, messageID
  );
};
