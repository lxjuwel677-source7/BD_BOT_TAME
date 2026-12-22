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

async function getName(api, uid, fallback = "অজানা") {
  try {
    const info = await api.getUserInfo(uid);
    if (info && info[uid] && info[uid].name) return info[uid].name;
  } catch (e) {}
  return fallback;
}

module.exports.config = {
  name: "banlist",
  version: "2.0.0",
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "ব্যান করা ইউজারদের তালিকা (শুধু ADMINBOT)",
  commandCategory: "group",
  usages: "banlist",
  cooldowns: 3
};

module.exports.run = async ({ event, api }) => {
  const { threadID, messageID, senderID } = event;

  if (!isAdmin(senderID)) {
    return api.sendMessage("⛔ এই কমান্ড শুধু বট অ্যাডমিনরা চালাতে পারবে!", threadID, messageID);
  }

  ensureLoaded();

  const bannedUsers = Array.from(global.data.userBanned.entries());
  if (bannedUsers.length === 0) {
    return api.sendMessage("📋 কোনো ব্যান করা ইউজার নেই", threadID, messageID);
  }

  let msg = "╔════BAN LIST ════╗\n";
  for (const [id, data] of bannedUsers) {
    const userName = await getName(api, id, data.userName || "অজানা");
    msg += `\n👤 ${userName}\n`;
    msg += `   🆔 ${id}\n`;
    msg += `   📝 ${data.reason}\n`;
    msg += `   ♾️ স্থায়ী\n`;
    msg += `   👮 ${data.byName || "অজানা"}\n`;
  }
  msg += "╚═════════════════════╝";

  return api.sendMessage(msg, threadID, messageID);
};
