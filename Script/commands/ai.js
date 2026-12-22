const axios = require("axios");

// ================= MY API =================
const apiUrl = "https://juwel-ai-api.onrender.com/api/ai";
const API_KEY = "juwel-chat-api";

const RULE = "Your name is JUWEL AI. The user is from Bangladesh. If they write Bangla or Banglish (Bangla in English letters), reply in Bangla script, never Hindi. Otherwise reply in their language.";

module.exports.config = {
  name: "ai",
  version: "1.2",
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "AI Chat (UI + reply system)",
  commandCategory: "ai",
  usages: "[question]",
  cooldowns: 5,
  aliases: ["gemini", "gem"]
};

module.exports.run = async function({ api, event, args }) {
  const { threadID, messageID, senderID } = event;
  const content = args.join(" ");

  if (!content) {
    return api.sendMessage("❌ কিছু জিজ্ঞেস করো বেবি ❤️", threadID, messageID);
  }

  return askAI(api, threadID, messageID, senderID, content);
};

// Reply handler
module.exports.handleReply = async function({ api, event }) {
  const { threadID, messageID, senderID, body } = event;
  if (!body) return;
  return askAI(api, threadID, messageID, senderID, body);
};

async function askAI(api, threadID, messageID, senderID, content) {

  api.sendMessage("🔎 প্রশ্ন খুঁজতেছি...\n⏳ অপেক্ষা করো বেবি...", threadID, async (err, info) => {
    if (err || !info) return;

    try {

      const res = await axios.get(apiUrl, {
        params: { key: API_KEY, q: `${RULE}\n\nUser: ${content}` },
        timeout: 120000,
        validateStatus: () => true
      });

      const answer = String((res.data && res.data.reply) || "").trim();
      if (!answer) {
        throw new Error(JSON.stringify((res.data && res.data.error) || res.status).slice(0, 300));
      }

      // UI DESIGN
      const ui = `
╭─❍
│ 🤖 AI ASSISTANT
╰───────────────⧕

📝 𝗬𝗼𝘂𝗿 𝗤𝘂𝗲𝘀𝘁𝗶𝗼𝗻:
╭─────────────
${content}
╰─────────────

💬 𝗔𝗜 𝗥𝗲𝗽𝗹𝘆:
╭─────────────
${answer}
╰─────────────

╭─────────────
│ ❤️ AI Chat
│ 👑 Credits: ${module.exports.config.credits}
╰─────────────
`;

      api.editMessage(ui, info.messageID);

      // রিপ্লাই ধরার জন্য
      global.client.handleReply.push({
        name: module.exports.config.name,
        messageID: info.messageID,
        author: senderID
      });

    } catch (e) {
      api.editMessage("❌ Error: " + e.message, info.messageID);
    }
  }, messageID);
}
