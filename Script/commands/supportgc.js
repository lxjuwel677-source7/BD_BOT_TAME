module.exports.config = {
  name: "supportgc",
  aliases: ["sgc"],
  version: "2.0",
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "Support group এ নিজেকে অ্যাড করুন",
  commandCategory: "support",
  usages: "supportgc",
  cooldowns: 5
};

module.exports.run = async function ({ api, event, args }) {
  const supportGroupId = "1646660590151322"; // Support Group TID
  const userID = event.senderID;
  const commandThreadID = event.threadID;
  const prefix = (global.config && global.config.PREFIX) || "/";
  const title = "📌 𝐒ᴜᴘᴘᴏʀᴛ Gʀᴏᴜᴘ";

  // ভুল কমান্ড হলে ব্যবহার দেখাবে
  if (args && args.length > 0) {
    return api.sendMessage(
      `${title}\n\n❌ ভুল কমান্ড দিয়েছো!\n\n` +
      `✅ সঠিক ব্যবহার:\n` +
      `➤ ${prefix}supportgc\n` +
      `➤ ${prefix}sgc\n\n` +
      `(কমান্ডের পরে কিছু লেখার দরকার নেই)`,
      commandThreadID
    );
  }

  try {
    // ইউজার ইনফো
    const userInfo = await api.getUserInfo(userID);
    const userName = (userInfo[userID] && userInfo[userID].name) || "Unknown User";

    // সাপোর্ট গ্রুপ ইনফো
    const threadInfo = await api.getThreadInfo(supportGroupId);
    const participantIDs = threadInfo.participantIDs || [];
    const approvalOn = threadInfo.approvalMode === true;

    // আগে থেকেই গ্রুপে থাকলে
    if (participantIDs.includes(userID)) {
      return api.sendMessage(
        `${title}\n\n🤖 ${userName}, তুমি আগেই Support Group এ আছো।\n` +
        `📩 গ্রুপ খুঁজে না পেলে Message Request / Spam ফোল্ডার চেক করো।`,
        commandThreadID
      );
    }

    // অ্যাপ্রুভ চালু থাকলে
    if (approvalOn) {
      api.sendMessage(
        `${title}\n\n⏳ ${userName}, Support Group এ Approval চালু আছে।\n` +
        `অ্যাডমিন তোমাকে অ্যাপ্রুভ করা পর্যন্ত অপেক্ষা করো।`,
        commandThreadID
      );

      // সাপোর্ট গ্রুপে নোটিশ
      return api.sendMessage(
        `${title}\n\n🔔 Approval Request\n` +
        `👤 Name: ${userName}\n` +
        `🆔 UID: ${userID}\n\n` +
        `এই ইউজার supportgc কমান্ড দিয়েছে। Approval চালু আছে, ` +
        `অ্যাডমিনরা দয়া করে তাকে অ্যাপ্রুভ করুন। ✅`,
        supportGroupId
      );
    }

    // অ্যাপ্রুভ বন্ধ থাকলে অটো অ্যাড
    api.addUserToGroup(userID, supportGroupId, (err) => {
      if (err) {
        return api.sendMessage(
          `${title}\n\n⚠️ ${userName} কে যোগ করা যায়নি!\n` +
          `❗ Account private বা message request off থাকতে পারে।`,
          commandThreadID
        );
      }

      // কমান্ড গ্রুপে নোটিশ
      api.sendMessage(
        `${title}\n\n✅ ${userName} (ID: ${userID}) কে supportgc কমান্ডের মাধ্যমে ` +
        `সফলভাবে Support Group এ যোগ করা হয়েছে।`,
        commandThreadID
      );

      // সাপোর্ট গ্রুপে নোটিশ + ওয়েলকাম
      api.sendMessage(
        `${title}\n\n👤 New User Joined\n` +
        `🔹 Name: ${userName}\n` +
        `🔹 UID: ${userID}\n\n` +
        `✅ এই ইউজারকে supportgc কমান্ড দিয়ে অ্যাড করা হয়েছে।\n\n` +
        `🎉 স্বাগতম ${userName}! আমাদের Support Group এ তোমাকে ওয়েলকাম। ` +
        `কোনো সমস্যা থাকলে এখানে জানাও।`,
        supportGroupId
      );
    });
  } catch (e) {
    console.error(e);
    api.sendMessage("❌ কিছু একটা সমস্যা হয়েছে, পরে আবার চেষ্টা করুন।", commandThreadID);
  }
};
