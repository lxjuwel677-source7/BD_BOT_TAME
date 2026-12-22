const fs = require("fs-extra");
const path = require("path");

const BAN_FILE = path.join(__dirname, "bannedUsers.json");

if (!global.data) global.data = {};
if (!global.data.userBanned) global.data.userBanned = new Map();

function isAdmin(id) {
  const list = (global.config && global.config.ADMINBOT) || [];
  return list.map(String).includes(String(id));
}

function ensureLoaded() {
  if (global.data.userBanned.size > 0) return;
  try {
    if (fs.existsSync(BAN_FILE)) {
      const data = JSON.parse(fs.readFileSync(BAN_FILE, "utf8"));
      for (const id in data) global.data.userBanned.set(id, data[id]);
    }
  } catch (e) {
    console.error("❌ ব্যান ফাইল লোডে ত্রুটি:", e);
  }
}

function saveBan() {
  try {
    fs.writeFileSync(BAN_FILE, JSON.stringify(Object.fromEntries(global.data.userBanned), null, 2));
  } catch (e) {
    console.error("❌ ব্যান ডেটা সেভে ত্রুটি:", e);
  }
}

async function getName(api, uid, fallback = "অজানা") {
  try {
    const info = await api.getUserInfo(uid);
    if (info && info[uid] && info[uid].name) return info[uid].name;
  } catch (e) {}
  return fallback;
}

module.exports.config = {
  name: "unban",
  version: "2.0.0",
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "ব্যান করা ইউজারকে আনব্যান করুন (শুধু ADMINBOT)",
  commandCategory: "group",
  usages: "unban [@mention / reply / uid]",
  cooldowns: 3
};

module.exports.run = async ({ event, api, args }) => {
  const { threadID, messageID, messageReply, mentions, senderID } = event;

  if (!isAdmin(senderID)) {
    return api.sendMessage("⛔ এই কমান্ড শুধু বট অ্যাডমিনরা চালাতে পারবে!", threadID, messageID);
  }

  ensureLoaded();

  let targetID = null;
  if (messageReply) targetID = messageReply.senderID;
  else if (Object.keys(mentions || {}).length > 0) targetID = Object.keys(mentions)[0];
  else if (args[0]) targetID = args[0];

  if (!targetID) {
    return api.sendMessage(
      "⚠️ দয়া করে UID দিন / রিপ্লাই দিন / মেনশন করুন\n\n" +
        "উদাহরণ:\n➜ #unban @user\n➜ #unban 123456789\n➜ রিপ্লাই করে: #unban",
      threadID,
      messageID
    );
  }

  targetID = String(targetID);
  if (!/^\d+$/.test(targetID)) {
    return api.sendMessage("❌ সঠিক UID দিন (শুধু সংখ্যা)!", threadID, messageID);
  }

  if (!global.data.userBanned.has(targetID)) {
    return api.sendMessage("⚠️ এই ইউজার ব্যান করা নেই", threadID, messageID);
  }

  const banInfo = global.data.userBanned.get(targetID);
  const userName = await getName(api, targetID, banInfo.userName || "অজানা");

  global.data.userBanned.delete(targetID);
  saveBan();

  return api.sendMessage(
`🟢 UNBAN সফল

👤 ইউজার: ${userName}
🆔 UID: ${targetID}
📝 পূর্ববর্তী কারণ: ${banInfo.reason}
👮 ব্যান করেছিলেন: ${banInfo.byName || "অজানা"}
✅ এখন আনব্যান করা হয়েছে`,
    threadID,
    messageID
  );
};
