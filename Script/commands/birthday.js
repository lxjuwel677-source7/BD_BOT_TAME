const CREDIT = "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐";

module.exports.config = {
  name: "birthday",
  version: "5.0.0",
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "মেনশন বা রিপ্লাই করে জন্মদিনের শুভেচ্ছা পাঠান। বন্ধ করতে: birthday stop",
  commandCategory: "group",
  usages: "[@মেনশন] অথবা কারো মেসেজে রিপ্লাই দিয়ে birthday | বন্ধ করতে: birthday stop",
  cooldowns: 5,
  dependencies: {}
};

// থ্রেড অনুযায়ী চলমান শুভেচ্ছার টাইমার রাখা হয়
const running = {};

module.exports.run = async function ({ api, event, args }) {
  const { threadID, messageID } = event;

  // ক্রেডিট লক: ক্রেডিট বদলালে কমান্ড কাজ করবে না
  if (module.exports.config.credits !== CREDIT) {
    return api.sendMessage("⚠️ ক্রেডিট পরিবর্তন করা হয়েছে, তাই এই কমান্ড কাজ করবে না।", threadID, messageID);
  }

  // ===== স্টপ কমান্ড =====
  if (args[0] && ["stop", "স্টপ", "off"].includes(args[0].toLowerCase())) {
    if (running[threadID] && running[threadID].length > 0) {
      running[threadID].forEach(t => clearTimeout(t));
      delete running[threadID];
      return api.sendMessage("🛑 জন্মদিনের শুভেচ্ছা বন্ধ করা হয়েছে।", threadID, messageID);
    }
    return api.sendMessage("ℹ️ এখন কোনো জন্মদিনের শুভেচ্ছা চলছে না।", threadID, messageID);
  }

  // ইতিমধ্যে চললে আবার শুরু করতে দেবে না
  if (running[threadID] && running[threadID].length > 0) {
    return api.sendMessage("⏳ আগের শুভেচ্ছা এখনো চলছে। বন্ধ করতে লিখুন: birthday stop", threadID, messageID);
  }

  try {
    // ===== টার্গেট নির্ধারণ: মেনশন অথবা রিপ্লাই =====
    let targetID, name;

    if (event.mentions && Object.keys(event.mentions).length > 0) {
      targetID = Object.keys(event.mentions)[0];
      name = event.mentions[targetID].replace("@", "");
    } else if (event.type === "message_reply" && event.messageReply) {
      targetID = event.messageReply.senderID;
      const info = await api.getUserInfo(targetID);
      name = (info && info[targetID] && info[targetID].name) ? info[targetID].name : "বন্ধু";
    } else {
      return api.sendMessage(
        "🎂 যাকে শুভেচ্ছা জানাতে চান তাকে মেনশন করুন অথবা তার মেসেজে রিপ্লাই দিয়ে লিখুন: birthday 😘",
        threadID,
        messageID
      );
    }

    const tag = [{ id: targetID, tag: name }];
    const send = (msg) => api.sendMessage({ body: msg, mentions: tag }, threadID);

    // প্রতিটা ক্যাপশন ঠিক ৭ লাইনের (বর্ডারসহ)
    const captions = [
      // ১ম: ক্রেডিটসহ শুভেচ্ছা
      `╔═══ 🎉 𝗛𝗔𝗣𝗣𝗬 𝗕𝗜𝗥𝗧𝗛𝗗𝗔𝗬 🎉 ═══╗
💌 ${CREDIT} এর পক্ষ থেকে শুভেচ্ছা,
🎂 তোমার এই বিশেষ জন্মদিনে @${name},
🌟 আকাশ ভরা খুশি আর ভালোবাসা রইলো,
🥳 আজকের দিনটা হোক সবচেয়ে সুন্দর!
💖 শুভ জন্মদিন প্রিয়!
╚═════════════════════════╝`,

      `┏━━━━ 🌅 নতুন স্বপ্ন 🌅 ━━━━┓
🌸 আজ থেকে শুরু হোক নতুন এক অধ্যায়,
😊 যেখানে থাকবে শুধু হাসি আর আনন্দ,
💫 দুঃখ-কষ্ট যাক হারিয়ে দূর অজানায়,
🕊️ শান্তি আর সুখে ভরে উঠুক মন,
🎂 Happy Birthday @${name}! 💖
┗━━━━━━━━━━━━━━━━━━━━┛`,

      `✧･ﾟ: ✧･ﾟ: 🎂 :･ﾟ✧ :･ﾟ✧
🕯️ মোমবাতির আলোয় উজ্জ্বল হোক স্বপ্ন,
💨 ফুঁ দিয়ে নিভিয়ে ফেলো সব কষ্টের কালো,
🙏 মনে মনে চেয়ে নাও যা তোমার ভালো,
🎁 সব ইচ্ছা পূরণ হোক এই শুভক্ষণে,
🥰 শুভ জন্মদিন @${name}!
✧･ﾟ: ✧･ﾟ: 🎂 :･ﾟ✧ :･ﾟ✧`,

      `╭─────── 🌹 ───────╮
😍 তুমি এমন একজন, যার হাসিতে মন ভালো হয়,
💬 যার কথায় সব ক্লান্তি দূর হয়ে যায়,
🤗 যার উপস্থিতি জীবনকে করে সুন্দর,
💝 তাই তোমার জন্মদিন আমাদের কাছেও বিশেষ,
🎉 ভালো থেকো সবসময় @${name}!
╰─────── 🌹 ───────╯`,

      `▄▀▄▀▄ 🚀 𝗦𝗨𝗖𝗖𝗘𝗦𝗦 🚀 ▄▀▄▀▄
🏆 স্বপ্নের পথে এগিয়ে যাও তুমি,
💪 সব বাধা পেরিয়ে ছুঁয়ে ফেলো লক্ষ্য,
🔥 সফলতার চূড়ায় লিখো নিজের নাম,
🤝 আমরা আছি তোমার পাশে সবসময়,
🎂 Happy Birthday @${name}! 🥳
▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀`,

      `━━━━ ❖ 🤲 দোয়ার শুভেচ্ছা 🤲 ❖ ━━━━
🌙 আল্লাহ তোমাকে দিক নেক হায়াত,
💚 সুস্থতা আর শান্তিতে ভরে উঠুক জীবন,
🌿 পরিবার ও প্রিয়জনদের নিয়ে থাকো সুখে,
✨ প্রতিটা দিনে আসুক বরকত,
🎂 শুভ জন্মদিন @${name}! ❤️
━━━━━━━━━ ❖ ❖ ❖ ━━━━━━━━━`,

      `🎈🎈🎈 𝗣𝗔𝗥𝗧𝗬 𝗧𝗜𝗠𝗘 🎈🎈🎈
🎶 গান বাজাও, নাচো, হাসো প্রাণ খুলে,
🍕 আজকের দিনটা শুধুই তোমার জন্য,
🎊 কোনো টেনশন নয়, শুধু ফুল এনজয়,
🎁 সবাই মিলে করবো আজ হই-হুল্লোড়,
🎂 Happy Birthday @${name}! 😎
🎈🎈🎈🎈🎈🎈🎈🎈🎈🎈🎈`,

      `◥◣◥◣ 🌈 𝗥𝗔𝗜𝗡𝗕𝗢𝗪 🌈 ◢◤◢◤
🎨 সাত রঙের রংধনুর মতো সুন্দর হোক জীবন,
🌧️ সুখের বৃষ্টি ঝরুক তোমার উঠোনে,
🌺 ফুলের মতো সুবাস ছড়াক তোমার হাসি,
🦋 প্রজাপতির মতো উড়ে বেড়াও খুশিতে,
💐 শুভ জন্মদিন প্রিয় @${name}! 🥰
◢◤◢◤◢◤◢◤◢◤◢◤◢◤◢◤`,

      `┌──────── 🤝 ────────┐
⏳ সময় বদলায়, মানুষ বদলায়,
💎 তবু কিছু সম্পর্ক রয়ে যায় অটুট,
🫶 তোমার সাথে সেই সম্পর্ক থাকুক চিরকাল,
🌍 পৃথিবীর যেখানেই থাকো, ভালো থেকো,
🎂 Happy Birthday @${name}! 😘
└──────── 🤝 ────────┘`,

      `✦•····· 🎊 𝗙𝗜𝗡𝗔𝗟 𝗪𝗜𝗦𝗛 🎊 ·····•✦
💖 তুমি ভালো থাকো, হাসিখুশি থাকো সবসময়,
📸 আজকের এই দিনটা মনে রেখো সারাজীবন,
🙌 সবসময় পাশে আছি, থাকবো ইনশাআল্লাহ,
🎂 শুভ জন্মদিন @${name}! 🥳
💌 ${CREDIT}
━━━━━━ ✦ 𝗧𝗵𝗮𝗻𝗸 𝗬𝗼𝘂 ✦ ━━━━━━`
    ];

    // প্রতি ২ সেকেন্ড পর পর একটা করে মেসেজ
    running[threadID] = [];
    captions.forEach((msg, i) => {
      const t = setTimeout(() => {
        send(msg);
        if (i === captions.length - 1) delete running[threadID];
      }, i * 2000);
      running[threadID].push(t);
    });

  } catch (error) {
    console.error(error);
    delete running[threadID];
    api.sendMessage("❌ বার্তা পাঠাতে সমস্যা হয়েছে!\nদয়া করে আবার চেষ্টা করুন!", threadID, messageID);
  }
};