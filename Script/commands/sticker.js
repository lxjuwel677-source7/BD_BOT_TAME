// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const S = require("../../includes/whatsapp/state");
const { unwrap } = require("../../includes/whatsapp/events");

module.exports.config = {
  name: "sticker",
  aliases: ["s", "stk", "stiker"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "ছবি/GIF/ছোট ভিডিওতে রিপ্লাই করে sticker লিখলে স্টিকার বানিয়ে দেবে",
  commandCategory: "media",
  usages: "(ছবি/ভিডিওতে রিপ্লাই) sticker [crop]",
  cooldowns: 8
};

const MAX_VIDEO_SEC = 8;
const MAX_ANIMATED_BYTES = 950 * 1024; // WhatsApp অ্যানিমেটেড স্টিকারের সীমা ~১MB

function mediaKind(entry) {
  if (!entry || !entry.message) return null;
  const m = unwrap(entry.message);
  if (m.imageMessage) return "image";
  if (m.videoMessage) return "video";
  if (m.stickerMessage) return "sticker";
  return null;
}

function ffmpegPath() {
  try { return require("ffmpeg-static") || "ffmpeg"; } catch (_) { return "ffmpeg"; }
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    let err = "";
    const p = spawn(ffmpegPath(), args, { stdio: ["ignore", "ignore", "pipe"] });
    p.stderr.on("data", (d) => { err += d; if (err.length > 4000) err = err.slice(-4000); });
    p.on("error", (e) => reject(new Error(e.code === "ENOENT" ? "ffmpeg নেই" : e.message)));
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error("ffmpeg ব্যর্থ: " + err.split("\n").slice(-3).join(" ")))));
  });
}

async function imageToWebp(buf, crop) {
  let sharp;
  try { sharp = require("sharp"); } catch (_) { throw new Error("sharp মডিউল ইনস্টল নেই (npm install sharp)"); }
  return sharp(buf)
    .resize(512, 512, { fit: crop ? "cover" : "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 80 })
    .toBuffer();
}

async function videoToWebp(buf, crop) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stk-"));
  const inp = path.join(dir, "in.mp4");
  const out = path.join(dir, "out.webp");
  fs.writeFileSync(inp, buf);
  try {
    const tries = [
      { fps: 12, q: 40, size: 512 },
      { fps: 10, q: 28, size: 400 },
      { fps: 8, q: 20, size: 320 }
    ];
    let result = null;
    for (const t of tries) {
      const scale = crop
        ? `scale=${t.size}:${t.size}:force_original_aspect_ratio=increase,crop=${t.size}:${t.size}`
        : `scale=${t.size}:${t.size}:force_original_aspect_ratio=decrease,pad=${t.size}:${t.size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;
      await runFfmpeg(["-y", "-i", inp, "-t", String(MAX_VIDEO_SEC), "-an", "-vf", `fps=${t.fps},${scale},format=rgba`,
        "-c:v", "libwebp", "-lossless", "0", "-q:v", String(t.q), "-loop", "0", "-preset", "default", out]);
      result = fs.readFileSync(out);
      if (result.length <= MAX_ANIMATED_BYTES) break;
    }
    if (result.length > MAX_ANIMATED_BYTES) throw new Error("ভিডিওটা স্টিকারের জন্য বেশি বড় — আরও ছোট (৫-৮ সেকেন্ড) ক্লিপ দিন");
    return result;
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  }
}

module.exports.run = async function ({ api, event, args }) {
  const { threadID, messageID } = event;
  const P = (global.config && global.config.PREFIX) || ".";
  const crop = args.some((a) => String(a).toLowerCase() === "crop");

  // রিপ্লাই করা মেসেজ আগে, না থাকলে নিজের মেসেজের ছবি/ভিডিও (ক্যাপশনে sticker লিখলে)
  let entry = event.messageReply && event.messageReply.messageID ? S.getMsg(event.messageReply.messageID) : null;
  let kind = mediaKind(entry);
  if (!kind) { entry = S.getMsg(messageID); kind = mediaKind(entry); }
  if (!kind) return api.sendMessage(`🖼️ কোনো ছবি/GIF/ভিডিওতে রিপ্লাই করে ${P}sticker লিখুন।\n(মাঝখান কেটে বসাতে চাইলে: ${P}sticker crop)`, threadID, messageID);

  const sock = api.getSocket && api.getSocket();
  if (!sock) return api.sendMessage("⚠️ WhatsApp সংযুক্ত নেই, একটু পরে চেষ্টা করুন।", threadID, messageID);

  try { api.setMessageReaction("⏳", messageID, () => {}, true); } catch (_) {}
  try {
    const { downloadMediaMessage } = require("@whiskeysockets/baileys");
    const buf = await downloadMediaMessage(
      { key: entry.key, message: entry.message }, "buffer", {},
      { logger: require("pino")({ level: "silent" }), reuploadRequest: sock.updateMediaMessage }
    );
    let webp;
    if (kind === "sticker") webp = buf;
    else if (kind === "image") webp = await imageToWebp(buf, crop);
    else webp = await videoToWebp(buf, crop);

    const quoted = S.getMsg(messageID);
    await sock.sendMessage(S.jidFromId(threadID), { sticker: webp }, quoted ? { quoted: { key: quoted.key, message: quoted.message } } : {});
    try { api.setMessageReaction("✅", messageID, () => {}, true); } catch (_) {}
  } catch (e) {
    try { api.setMessageReaction("❌", messageID, () => {}, true); } catch (_) {}
    return api.sendMessage("❌ স্টিকার বানানো যায়নি: " + ((e && e.message) || e), threadID, messageID);
  }
};
