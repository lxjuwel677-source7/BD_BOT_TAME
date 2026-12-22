const fs = require("fs");
const path = require("path");
const axios = require("axios");

module.exports.config = {
  name: "spam",
  version: "1.2.0",
  hasPermssion: 2,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "Spam a message or a replied message (config admin only, 1 minute cooldown)",
  commandCategory: "spam",
  usages: "[msg] [amount] | (reply to a message) [amount]",
  cooldowns: 60, // 60 সেকেন্ড = 1 মিনিট
  dependencies: { axios: "" },
};

const COOLDOWN_MS = 60 * 1000;
const MIN_COUNT = 1;
const MAX_COUNT = 500;
const lastUsed = new Map();

const EXT = {
  photo: "jpg",
  video: "mp4",
  audio: "mp3",
  animated_image: "gif",
};

const send = (api, content, threadID) =>
  new Promise((resolve) => api.sendMessage(content, threadID, () => resolve()));

module.exports.run = async function ({ api, event, args }) {
  const { threadID, messageID, senderID } = event;

  // শুধু config.json এর ADMINBOT লিস্টের অ্যাডমিন
  const admins = (global.config.ADMINBOT || []).map(String);
  if (!admins.includes(String(senderID))) {
    return api.sendMessage("Only Bot Admin Can Use this command", threadID, messageID);
  }

  const isReply = event.type === "message_reply" && event.messageReply;

  const P = global.config.PREFIX;
  const helpText =
    `📖 SPAM COMMAND HELP\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `1️⃣ সাধারণ মেসেজ স্প্যাম:\n` +
    `   ${P}spam [মেসেজ] [সংখ্যা]\n` +
    `   উদাহরণ: ${P}spam 😂 100\n` +
    `   উদাহরণ: ${P}spam hello world 10\n\n` +
    `2️⃣ রিপ্লাই করা মেসেজ স্প্যাম:\n` +
    `   কোনো মেসেজে রিপ্লাই করে লিখুন:\n` +
    `   ${P}spam [সংখ্যা]\n` +
    `   উদাহরণ: ${P}spam 20\n` +
    `   ✔ টেক্সট, স্টিকার, ফটো, ভিডিও সবই কাজ করবে\n\n` +
    `📌 নিয়মাবলী:\n` +
    `• সর্বনিম্ন ${MIN_COUNT}টা, সর্বোচ্চ ${MAX_COUNT}টা\n` +
    `• ${MAX_COUNT} এর বেশি দিলেও ${MAX_COUNT}টাই যাবে\n` +
    `• একবার চালালে ${COOLDOWN_MS / 1000} সেকেন্ড (১ মিনিট) কুলডাউন\n` +
    `• শুধু বট অ্যাডমিন চালাতে পারবে\n` +
    `• সংখ্যা সবসময় শেষে দিতে হবে`;

  // রিপ্লাই মোডে: spam [amount] | সাধারণ মোডে: spam [msg] [amount]
  if ((isReply && args.length < 1) || (!isReply && args.length < 2)) {
    return api.sendMessage(`❌ ভুল কমান্ড!\n\n${helpText}`, threadID, messageID);
  }

  let count = parseInt(args[args.length - 1], 10);
  if (isNaN(count)) {
    return api.sendMessage(`❌ শেষে একটি সংখ্যা দিতে হবে!\n\n${helpText}`, threadID, messageID);
  }
  // সর্বনিম্ন 1, সর্বোচ্চ 500
  count = Math.min(MAX_COUNT, Math.max(MIN_COUNT, count));

  // ১ মিনিট কুলডাউন
  const now = Date.now();
  const remaining = COOLDOWN_MS - (now - (lastUsed.get(senderID) || 0));
  if (remaining > 0) {
    return api.sendMessage(
      `⏳ Cooldown! Please wait ${Math.ceil(remaining / 1000)} seconds.`,
      threadID,
      messageID
    );
  }
  lastUsed.set(senderID, now);

  // ---------- সাধারণ টেক্সট স্প্যাম ----------
  if (!isReply) {
    const msg = args.slice(0, -1).join(" ");
    // সব মেসেজ একসাথে পাঠানো হবে
    const jobs = [];
    for (let i = 0; i < count; i++) jobs.push(send(api, msg, threadID));
    await Promise.all(jobs);
    return;
  }

  // ---------- রিপ্লাই করা মেসেজ স্প্যাম ----------
  const replied = event.messageReply;
  const body = replied.body || "";
  const attachments = replied.attachments || [];

  const stickers = attachments.filter((a) => a.type === "sticker");
  const media = attachments.filter((a) => a.type !== "sticker" && a.url);

  // ফটো/ভিডিও ইত্যাদি একবার ডাউনলোড করে রাখা
  const cacheDir = path.join(__dirname, "cache");
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
  const files = [];

  try {
    for (let i = 0; i < media.length; i++) {
      const a = media[i];
      const ext = EXT[a.type] || (a.filename ? a.filename.split(".").pop() : "dat");
      const file = path.join(cacheDir, `spam_${Date.now()}_${i}.${ext}`);
      try {
        const res = await axios.get(a.url, { responseType: "arraybuffer" });
        fs.writeFileSync(file, Buffer.from(res.data));
        files.push(file);
      } catch (e) {
        // ডাউনলোড না হলে ওই অ্যাটাচমেন্ট বাদ যাবে
      }
    }

    if (!body && !stickers.length && !files.length) {
      return api.sendMessage("This message can't be spammed.", threadID, messageID);
    }

    // সব মেসেজ একসাথে পাঠানো হবে
    const jobs = [];
    for (let i = 0; i < count; i++) {
      // টেক্সট + ফটো/ভিডিও একসাথে
      if (body || files.length) {
        const content = {};
        if (body) content.body = body;
        if (files.length) content.attachment = files.map((f) => fs.createReadStream(f));
        jobs.push(send(api, content, threadID));
      }
      // স্টিকার
      for (const s of stickers) {
        jobs.push(send(api, { sticker: s.ID || s.stickerID }, threadID));
      }
    }
    await Promise.all(jobs);
  } finally {
    for (const f of files) {
      try { fs.unlinkSync(f); } catch (e) {}
    }
  }
};
