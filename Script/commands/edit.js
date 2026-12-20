const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

// ================= IMAGE LIBRARY (sharp থাকলে sharp, না থাকলে jimp) =================
let sharp = null;
let Jimp = null;
try { sharp = require("sharp"); } catch (e) {}
try { const j = require("jimp"); Jimp = j.Jimp || j; } catch (e) {}

// ================= MY API =================
const API_URL = "https://juwel-edit-api-2.onrender.com/api/edit";
const API_KEY = "juwelfree"; // ফর্ক ইউজারদের ফ্রি key

// ================= CONFIG =================
module.exports.config = {
  name: "edit",
  version: "3.2.0",
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "Advanced AI Image Editor (অরিজিনাল সাইজ বজায় রাখে)",
  commandCategory: "ai",
  usages: "edit [prompt]",
  cooldowns: 1
};

// ================= LIMIT (প্রতি ১ ঘন্টায়) =================
const USER_LIMIT = 10;
const GROUP_ADMIN_LIMIT = 20;
const HOUR = 60 * 60 * 1000;

const usage = new Map();
const stats = new Map();
const history = new Map();

async function getLimit(api, threadID, senderID) {
  if (global.config.ADMINBOT.includes(senderID)) return Infinity;
  try {
    const info = await api.getThreadInfo(threadID);
    if (info.adminIDs?.some(a => String(a.id || a) === String(senderID))) {
      return GROUP_ADMIN_LIMIT;
    }
  } catch (e) {}
  return USER_LIMIT;
}

// ================= SIZE HELPERS =================
// ছবির width/height বের করে
async function getImageSize(buffer) {
  if (sharp) {
    const meta = await sharp(buffer).metadata();
    return { width: meta.width, height: meta.height };
  }
  if (Jimp) {
    const img = await Jimp.read(buffer);
    return { width: img.bitmap.width, height: img.bitmap.height };
  }
  return null;
}

// এডিট করা ছবিকে অরিজিনালের হুবহু সাইজে আনে
// fit "cover" = ছবি স্ট্রেচ/চ্যাপ্টা হবে না, দরকার হলে কিনারা থেকে সামান্য কাটবে
async function resizeTo(buffer, width, height) {
  if (sharp) {
    return sharp(buffer)
      .resize(width, height, { fit: "cover", position: "centre" })
      .jpeg({ quality: 95 })
      .toBuffer();
  }
  if (Jimp) {
    const img = await Jimp.read(buffer);
    if (typeof img.getBufferAsync === "function") {
      // jimp v0.x
      img.cover(width, height).quality(95);
      return img.getBufferAsync(Jimp.MIME_JPEG);
    }
    // jimp v1.x
    img.cover({ w: width, h: height });
    return img.getBuffer("image/jpeg", { quality: 95 });
  }
  return buffer; // কোনো লাইব্রেরি না থাকলে যেমন আছে তেমন
}

// অরিজিনাল ছবির সাইজ: আগে ডাউনলোড করে মাপে, না পারলে attachment এর তথ্য থেকে নেয়
async function getOriginalSize(photo) {
  try {
    const res = await axios.get(photo.url, { responseType: "arraybuffer", timeout: 60000 });
    const size = await getImageSize(Buffer.from(res.data));
    if (size?.width && size?.height) return size;
  } catch (e) {
    console.error("⚠️ Original size read failed:", e.message);
  }
  if (photo.width && photo.height) return { width: photo.width, height: photo.height };
  if (photo.largePreviewWidth && photo.largePreviewHeight) {
    return { width: photo.largePreviewWidth, height: photo.largePreviewHeight };
  }
  return null;
}

// ================= RUN =================
module.exports.run = async function ({ api, event, args }) {
  const { threadID, messageID, senderID } = event;

  const promptRaw = args.join(" ");
  if (!promptRaw) {
    return api.sendMessage(
      "📸 ছবিতে রিপ্লাই দিয়ে লিখুন: edit আপনি কী চান\n💬 বাংলা বা English দুটোই চলবে",
      threadID,
      messageID
    );
  }

  const photo = event.messageReply?.attachments?.[0];
  if (event.type !== "message_reply" || !photo || photo.type !== "photo") {
    return api.sendMessage("❌ Please reply to an image", threadID, messageID);
  }

  const limit = await getLimit(api, threadID, senderID);
  const used = (usage.get(senderID) || []).filter(t => Date.now() - t < HOUR);
  if (used.length >= limit) {
    const wait = Math.ceil((used[0] + HOUR - Date.now()) / 60000);
    return api.sendMessage(
      `⛔ ১ ঘন্টার লিমিট (${limit}টা) শেষ। ${wait} মিনিট পর চেষ্টা করুন।`,
      threadID,
      messageID
    );
  }
  const stamp = Date.now();
  usage.set(senderID, [...used, stamp]);

  const loading = await new Promise(resolve => {
    api.sendMessage(
      `╭─❍ AI IMAGE EDITOR
│ 🎨 Processing...
│ 📝 ${promptRaw}
│ ⏳ Please wait...
╰──────────────`,
      threadID,
      (e, info) => resolve(info)
    );
  });
  const removeLoading = () => loading && api.unsendMessage(loading.messageID);

  try {
    // অরিজিনাল সাইজ আর API কল একসাথে চলবে, তাই সময় বাড়বে না
    const [originalSize, res] = await Promise.all([
      getOriginalSize(photo),
      axios.get(API_URL, {
        params: { key: API_KEY, url: photo.url, prompt: promptRaw },
        timeout: 180000,
        validateStatus: () => true
      })
    ]);

    if (!res.data || !res.data.image) {
      throw new Error(JSON.stringify(res.data?.error || res.status).slice(0, 300));
    }

    const img = await axios.get(res.data.image, {
      responseType: "arraybuffer",
      timeout: 120000
    });

    let outBuffer = Buffer.from(img.data);

    // ===== অরিজিনাল সাইজে ফেরত আনা =====
    if (originalSize && (sharp || Jimp)) {
      try {
        const editedSize = await getImageSize(outBuffer);
        if (
          !editedSize ||
          editedSize.width !== originalSize.width ||
          editedSize.height !== originalSize.height
        ) {
          outBuffer = await resizeTo(outBuffer, originalSize.width, originalSize.height);
        }
      } catch (e) {
        console.error("⚠️ Resize failed, sending as-is:", e.message);
      }
    } else if (!sharp && !Jimp) {
      console.error("⚠️ sharp বা jimp ইনস্টল নেই, তাই সাইজ ঠিক করা যায়নি। চালান: npm i sharp");
    }

    const cacheDir = path.join(__dirname, "cache");
    await fs.ensureDir(cacheDir);
    const filePath = path.join(cacheDir, `edit_${Date.now()}.jpg`);
    await fs.writeFile(filePath, outBuffer);

    removeLoading();

    stats.set(senderID, (stats.get(senderID) || 0) + 1);

    const userHistory = history.get(senderID) || [];
    userHistory.unshift(promptRaw);
    history.set(senderID, userHistory.slice(0, 5));

    const sizeLine = originalSize ? `┃ 📐 Size: ${originalSize.width}×${originalSize.height}\n` : "";

    return api.sendMessage(
      {
        body:
`╭━━━━━━━━━━━━━━╮
┃ ✅ EDIT COMPLETE
┃
┃ 🎨 Prompt: ${promptRaw}
${sizeLine}┃ 👤 Edits: ${stats.get(senderID)}
┃
┃ 👑 Credits:
┃ ${module.exports.config.credits}
╰━━━━━━━━━━━━━━╯`,
        attachment: fs.createReadStream(filePath)
      },
      threadID,
      () => {
        try { fs.unlinkSync(filePath); } catch (e) {}
      },
      messageID
    );
  } catch (e) {
    console.error("❌ Edit error:", e.message);
    // ব্যর্থ হলে লিমিট থেকে কাটবে না
    usage.set(senderID, (usage.get(senderID) || []).filter(t => t !== stamp));
    removeLoading();
    return api.sendMessage(
      `❌ Error: ${e.message || "Image edit failed. Try again."}`,
      threadID,
      messageID
    );
  }
};

// ================= EXTRA =================
module.exports.history = (event, api) => {
  const data = history.get(event.senderID) || [];
  return api.sendMessage(
    data.length
      ? "╭─❍ HISTORY\n" + data.map((x, i) => `│ ${i + 1}. ${x}`).join("\n") + "\n╰──────────────"
      : "No history found",
    event.threadID,
    event.messageID
  );
};

module.exports.stats = (event, api) => {
  return api.sendMessage(
    `╭─❍ STATS\n│ Total Edits: ${stats.get(event.senderID) || 0}\n╰──────────────`,
    event.threadID,
    event.messageID
  );
};
