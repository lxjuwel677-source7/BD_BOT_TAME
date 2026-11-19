// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const TS = require("../../includes/lib/threadStore");
const S = require("../../includes/whatsapp/state");
const { unwrap, bodyOf } = require("../../includes/whatsapp/events");

module.exports.config = {
  name: "antidelete",
  aliases: ["antiunsend"],
  version: "1.0.0",
  hasPermssion: 1,
  credits: "MR JUWEL",
  description: "কেউ মেসেজ ডিলিট করলে বট সেটা গ্রুপে আবার দেখাবে (চালু/বন্ধ)",
  commandCategory: "group",
  usages: "<on|off>",
  cooldowns: 3
};

module.exports.handleEvent = async function ({ api, event, Threads }) {
  try {
    if (event.type !== "message_unsend") return;
    const data = await TS.get(Threads, event.threadID);
    if (!data.antiDelete) return;

    const entry = S.getMsg(event.messageID);
    if (!entry || !entry.message) return; // ক্যাশে নেই (বটের পুনরায় চালুর আগের মেসেজ)
    const botId = String(api.getCurrentUserID());
    const author = String(entry.senderID || event.senderID);
    if (author === botId) return;
    if (global.config && (global.config.ADMINBOT || []).map(String).includes(author)) return;

    const msg = unwrap(entry.message);
    const text = bodyOf(msg) || "";
    const tag = "@u";
    const head = `🗑️ ${tag} একটা মেসেজ ডিলিট করেছে`;
    const mentions = [{ tag, id: author }];

    // মিডিয়া থাকলে ডাউনলোড করে আবার পাঠানো
    const mediaKey = ["imageMessage", "videoMessage", "audioMessage", "stickerMessage", "documentMessage"].find((k) => msg[k]);
    const sock = api.getSocket && api.getSocket();
    if (mediaKey && sock) {
      try {
        const { downloadMediaMessage } = require("@whiskeysockets/baileys");
        const buf = await downloadMediaMessage(
          { key: entry.key, message: entry.message }, "buffer", {},
          { logger: require("pino")({ level: "silent" }), reuploadRequest: sock.updateMediaMessage }
        );
        const m = msg[mediaKey];
        await api.sendMessage({ body: head + (text ? `\n📝 ${text}` : ""), mentions }, event.threadID);
        const jid = S.jidFromId(event.threadID);
        const content =
          mediaKey === "imageMessage" ? { image: buf } :
          mediaKey === "videoMessage" ? { video: buf, mimetype: m.mimetype } :
          mediaKey === "audioMessage" ? { audio: buf, mimetype: m.mimetype || "audio/ogg; codecs=opus" } :
          mediaKey === "stickerMessage" ? { sticker: buf } :
          { document: buf, mimetype: m.mimetype, fileName: m.fileName || "file" };
        await sock.sendMessage(jid, content);
        return;
      } catch (e) {
        console.log("[antidelete] media resend failed:", e && e.message);
      }
    }
    if (text) return api.sendMessage({ body: `${head}:\n\n${text}`, mentions }, event.threadID);
    if (mediaKey) return api.sendMessage({ body: head + " (মিডিয়া ফাইল, ফেরত আনা যায়নি)", mentions }, event.threadID);
  } catch (_) {}
};

module.exports.run = async function ({ api, event, args, Threads }) {
  const { threadID, messageID } = event;
  const P = (global.config && global.config.PREFIX) || ".";
  const mode = String(args[0] || "").toLowerCase();
  const data = await TS.get(Threads, threadID);
  if (!["on", "off"].includes(mode)) {
    return api.sendMessage(`🗑️ Anti-Delete এখন: ${data.antiDelete ? "চালু ✅" : "বন্ধ ❌"}\nব্যবহার: ${P}antidelete on / off`, threadID, messageID);
  }
  await TS.update(Threads, threadID, (d) => { d.antiDelete = mode === "on"; });
  return api.sendMessage(`✅ Anti-Delete ${mode === "on" ? "চালু করা হয়েছে — কেউ মেসেজ ডিলিট করলে আমি আবার দেখাব।" : "বন্ধ করা হয়েছে।"}`, threadID, messageID);
};
