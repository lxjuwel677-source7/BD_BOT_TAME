const fs = require("fs-extra");

module.exports.config = {
  name: "help",
  version: "6.1.0",
  hasPermssion: 0,
  credits: "乛 MR ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "All commands in one serial list + command info",
  commandCategory: "system",
  usages: "[command name]",
  cooldowns: 0
};

// ── 𝙼𝚘𝚗𝚘 𝙵𝚘𝚗𝚝 (𝙰𝙱𝙲𝙳 / 𝚊𝚋𝚌𝚍 / 𝟶𝟷𝟸𝟹) ──
function toMono(text) {
  return Array.from(String(text)).map(c => {
    const code = c.codePointAt(0);
    if (code >= 65 && code <= 90)  return String.fromCodePoint(0x1D670 + code - 65); // A-Z
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1D68A + code - 97); // a-z
    if (code >= 48 && code <= 57)  return String.fromCodePoint(0x1D7F6 + code - 48); // 0-9
    return c;
  }).join("");
}

// ── ⚙ সেটিংস ──
const COOLDOWN_BOT_ADMIN   = 0;                // কনফিগের অ্যাডমিন: কুলডাউন নেই
const COOLDOWN_GROUP_ADMIN = 1 * 60 * 1000;    // গ্রুপ অ্যাডমিন: ১ মিনিট
const COOLDOWN_USER        = 2 * 60 * 1000;    // নর্মাল ইউজার: ২ মিনিট
const AUTO_DELETE          = 5 * 60 * 1000;    // ৫ মিনিট পর মেসেজ অটো ডিলিট
const MAX_LEN              = 4900;             // এক মেসেজে সর্বোচ্চ কত অক্ষর (এর বেশি হলে ছোট ফরম্যাটে যাবে)
const userCooldowns = new Map();

// ── 🗑️ অটো ডিলিট ──
function scheduleDelete(api, info) {
  if (!info || !info.messageID) return;
  setTimeout(() => {
    try { api.unsendMessage(info.messageID); } catch (e) {}
  }, AUTO_DELETE);
}

function sendAutoDelete(api, msg, threadID, replyID) {
  return api.sendMessage(msg, threadID, (err, info) => {
    if (!err) scheduleDelete(api, info);
  }, replyID);
}

// ── একটার পর একটা মেসেজ পাঠানো (সিরিয়াল ঠিক রাখতে) ──
function sendAutoDeleteAsync(api, msg, threadID, replyID) {
  return new Promise(resolve => {
    api.sendMessage(msg, threadID, (err, info) => {
      if (!err) scheduleDelete(api, info);
      resolve();
    }, replyID);
  });
}

// ── config.json পড়া ──
function readConfig() {
  try {
    const configPath = __dirname + "/../../config.json";
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, "utf-8"));
    }
  } catch (e) {}
  return {};
}

function getPrefix() {
  const cfgJson = readConfig();
  return cfgJson.PREFIX || global.config?.PREFIX || "!";
}

// ── 🤖 কনফিগ থেকে বটের নাম ──
function getBotName() {
  const cfgJson = readConfig();
  return cfgJson.BOTNAME || global.config?.BOTNAME || "⎯꯭𓆩꯭𝆺𝅥😻⃞𝐑⃞𝐈⃞𝐘⃞𝐀⃞༢࿐";
}

// ── 👑 কনফিগ থেকে অ্যাডমিনের নাম ──
function getAdminName() {
  const cfgJson = readConfig();
  return cfgJson.ADMIN_NAME || cfgJson.OWNER_NAME || global.config?.ADMIN_NAME || global.config?.OWNER_NAME || "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐";
}

// ── 🔎 কনফিগে থাকা বট অ্যাডমিন কিনা ──
function isBotAdmin(senderID) {
  const cfgJson = readConfig();
  const list = [
    ...(Array.isArray(cfgJson.ADMINBOT) ? cfgJson.ADMINBOT : []),
    ...(Array.isArray(global.config?.ADMINBOT) ? global.config.ADMINBOT : [])
  ].map(String);
  return list.includes(String(senderID));
}

// ── 🔎 গ্রুপ অ্যাডমিন কিনা ──
async function isGroupAdmin(api, threadID, senderID) {
  try {
    const info = await api.getThreadInfo(threadID);
    const ids = (info.adminIDs || []).map(a => String(a.id || a));
    return ids.includes(String(senderID));
  } catch (e) {
    return false;
  }
}

// ── 📋 নির্দিষ্ট কমান্ডের তথ্য ──
async function sendCommandInfo(api, event, commandName) {
  const { threadID, messageID } = event;
  const { commands } = global.client;
  const prefix = getPrefix();

  const cmd = commands.get(commandName.toLowerCase());
  if (!cmd) {
    return sendAutoDelete(api,
      `╔════════════════╗\n║  ❌ ${toMono("NOT FOUND")} ❌  ║\n╚════════════════╝\n\n` +
      `「 ${toMono(commandName)} 」 নামে কোনো কমান্ড নেই!\n\n` +
      `📌 ${toMono("All commands")}: ${toMono(prefix + "help")}`,
      threadID, messageID
    );
  }

  const cfg = cmd.config || {};
  const botName = getBotName();
  const adminName = getAdminName();

  const permMap = {
    0: "👤 " + toMono("All User"),
    1: "🛡️ " + toMono("Group Admin"),
    2: "👑 " + toMono("Bot Admin"),
    3: "🔱 " + toMono("Owner")
  };
  const perm = permMap[cfg.hasPermssion] || permMap[0];

  const infoText =
`╔════════════════╗
║  ✨ ${toMono("COMMAND INFO")} ✨
╠════════════════╣
║ 🔖 ${toMono("Name")} ⇢ ${toMono(cfg.name || commandName)}
║ 📄 ${toMono("Usage")} ⇢ ${toMono(cfg.usages || "No usage")}
║ 📜 ${toMono("Desc")} ⇢ ${toMono(cfg.description || "No description")}
║ 🔑 ${toMono("Perm")} ⇢ ${perm}
║ 👨‍💻 ${toMono("Credit")} ⇢ ${cfg.credits || "Unknown"}
║ 📂 ${toMono("Category")} ⇢ ${toMono(cfg.commandCategory || "system")}
║ ⏳ ${toMono("Cooldown")} ⇢ ${toMono(cfg.cooldowns || 0)}s
╠════════════════╣
║ ⚙ ${toMono("Prefix")} ⇢ ${toMono(prefix)}
║ 🤖 ${toMono("Bot")} ⇢ ${botName}
║ 👑 ${toMono("Admin")} ⇢ ${adminName}
╚════════════════╝`;

  return sendAutoDelete(api, infoText, threadID, messageID);
}

// ── 🔥 Main Help Function ──
async function sendHelp(api, event, args) {
  if (args && args.length > 0) {
    return sendCommandInfo(api, event, args[0].trim());
  }

  const { commands } = global.client;
  const { threadID, messageID } = event;
  const prefix = getPrefix();
  const botName = getBotName();
  const adminName = getAdminName();

  // সব কমান্ড A-Z সিরিয়ালে
  const allCmds = [...new Set(
    [...commands.keys()].map(n => (n || "").trim()).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));

  // ── এক সিরিয়ালে লিস্ট: প্রতি লাইনে একটা কমান্ড, কোনো ফাঁক নেই ──
  const pad = String(allCmds.length).length;
  const lines = allCmds.map((cmd, i) =>
    `【${toMono(String(i + 1).padStart(pad, "0"))}】 ➜ ${toMono(cmd)}`
  );

  const header =
`┏━━━━━━━━━━━━━━━━┓
   ✿ ${toMono("COMMAND LIST")} ✿
┗━━━━━━━━━━━━━━━━┛
`;

  const footer =
`
┏━━━━━━━━━━━━━━━━┓
  ✦ ${toMono("Total")}: ${toMono(allCmds.length)} ${toMono("Commands")} ✦
  📌 ${toMono("Info")}: ${toMono(prefix)}${toMono("help")} ${toMono("<cmd>")}
  🤖 ${toMono("Bot")}: ${botName}
  👑 ${toMono("Admin")}: ${adminName}
┗━━━━━━━━━━━━━━━━┛`;

  // ── সব কমান্ড একটাই মেসেজে। মেসেজ বেশি বড় হলে মেসেঞ্জার কেটে দেয়, তাই
  //    দরকার হলে লিস্টটা নিজে নিজে ছোট ফরম্যাটে নামিয়ে আনা হবে ──
  const plainLines = allCmds.map((cmd, i) =>
    `【${String(i + 1).padStart(pad, "0")}】 ➜ ${cmd}`
  );

  // কমান্ডের নাম মনো ফন্টেই থাকবে, শুধু নম্বরটা সাধারণ অঙ্কে (মেসেজ ছোট করার জন্য)
  const semiLines = allCmds.map((cmd, i) =>
    `${String(i + 1).padStart(pad, "0")} ➜ ${toMono(cmd)}`
  );

  let body = header + lines.join("\n") + footer;           // ১) পুরো মনো ফন্ট (আগের মতো)
  if (body.length > MAX_LEN) {
    body = header + semiLines.join("\n") + footer;         // ২) নাম মনো ফন্টে, নম্বর সাধারণ
  }
  if (body.length > MAX_LEN) {
    body = header + plainLines.join("\n") + footer;        // ৩) সব সাধারণ ফন্ট
  }
  if (body.length > MAX_LEN) {
    const rows = [];                                       // ৪) এক লাইনে ২টা কমান্ড
    for (let i = 0; i < plainLines.length; i += 2) {
      rows.push(plainLines.slice(i, i + 2).join("   "));
    }
    body = header + rows.join("\n") + footer;
  }

  return sendAutoDelete(api, body, threadID, messageID);
}

// ── শুধু prefix দিয়ে চলবে ──
module.exports.run = async function ({ api, event, args }) {
  const { threadID, messageID, senderID } = event;

  // ── রোল অনুযায়ী কুলডাউন ──
  let cooldown;
  if (isBotAdmin(senderID)) {
    cooldown = COOLDOWN_BOT_ADMIN;
  } else if (await isGroupAdmin(api, threadID, senderID)) {
    cooldown = COOLDOWN_GROUP_ADMIN;
  } else {
    cooldown = COOLDOWN_USER;
  }

  if (cooldown > 0) {
    const now = Date.now();
    const last = userCooldowns.get(senderID);

    if (last && now - last < cooldown) {
      const remain = Math.ceil((cooldown - (now - last)) / 1000);
      const min = Math.floor(remain / 60);
      const sec = remain % 60;
      return sendAutoDelete(
        api,
        `⏳ ${toMono("Cooldown")}!\n\n` +
        `আপনি এইমাত্র help কমান্ড ব্যবহার করেছেন।\n` +
        `আবার ব্যবহার করতে অপেক্ষা করুন: ${min} মিনিট ${sec} সেকেন্ড`,
        threadID, messageID
      );
    }

    userCooldowns.set(senderID, now);
  }

  return sendHelp(api, event, args);
};
