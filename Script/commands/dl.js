// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const axios = require("axios");

module.exports.config = {
  name: "dl",
  aliases: ["tiktok", "tt", "fb", "fbdl", "facebook", "insta", "ig"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "MR JUWEL",
  description: "TikTok / Facebook / Instagram ইত্যাদির ভিডিও লিংক থেকে ডাউনলোড",
  commandCategory: "media",
  usages: "<ভিডিও লিংক> (বা লিংকওয়ালা মেসেজে রিপ্লাই)",
  cooldowns: 10,
  dependencies: { axios: "" }
};

const MAX_BYTES = 60 * 1024 * 1024;
const URL_RE = /https?:\/\/[^\s]+/i;

function pickLink(res) {
  if (!res) return null;
  if (typeof res === "string") return res;
  const d = res.data && typeof res.data === "object" ? res.data : res;
  const cands = [d.high, d.hd, d.url, d.video, d.low, d.sd, res.url, res.high, res.low];
  for (const c of cands) if (typeof c === "string" && /^https?:\/\//i.test(c)) return c;
  if (Array.isArray(d)) for (const x of d) { const l = pickLink(x); if (l) return l; }
  return null;
}

module.exports.run = async function ({ api, event, args }) {
  const { threadID, messageID } = event;
  const P = (global.config && global.config.PREFIX) || ".";
  const fromArgs = (args.join(" ").match(URL_RE) || [])[0];
  const fromReply = event.messageReply && event.messageReply.body ? (String(event.messageReply.body).match(URL_RE) || [])[0] : null;
  const url = fromArgs || fromReply;
  if (!url) return api.sendMessage(`📥 ব্যবহার: ${P}dl <ভিডিও লিংক>\nTikTok, Facebook, Instagram ইত্যাদি চলবে।`, threadID, messageID);

  try { api.setMessageReaction("⏳", messageID, () => {}, true); } catch (_) {}
  try {
    const { alldown } = require("shaon-videos-downloader");
    const res = await alldown(url);
    const link = pickLink(res);
    if (!link) throw new Error("ভিডিওর লিংক পাওয়া যায়নি (প্রাইভেট/অসমর্থিত লিংক হতে পারে)");

    const r = await axios.get(link, { responseType: "arraybuffer", timeout: 120000, maxContentLength: MAX_BYTES, maxBodyLength: MAX_BYTES, headers: { "User-Agent": "Mozilla/5.0" } });
    const buf = Buffer.from(r.data);
    if (!buf.length) throw new Error("খালি ফাইল পাওয়া গেছে");

    const title = res && res.data && res.data.title ? String(res.data.title).slice(0, 120) : "";
    await api.sendMessage({ body: "✅ ডাউনলোড সম্পন্ন" + (title ? `\n📝 ${title}` : ""), attachment: buf }, threadID, messageID);
    try { api.setMessageReaction("✅", messageID, () => {}, true); } catch (_) {}
  } catch (e) {
    try { api.setMessageReaction("❌", messageID, () => {}, true); } catch (_) {}
    const tooBig = e && /maxContentLength|exceeded/i.test(String(e.message));
    return api.sendMessage("❌ ডাউনলোড হয়নি: " + (tooBig ? "ভিডিও ৬০MB-এর বেশি বড়" : (e && e.message) || e), threadID, messageID);
  }
};
