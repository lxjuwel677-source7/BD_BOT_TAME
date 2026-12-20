// effect — Messenger message effect টেস্ট + on/off
//   effect        → সব effect একটা একটা করে টেস্ট মেসেজ পাঠাবে
//   effect fire   → নির্দিষ্ট effect দিয়ে টেস্ট
//   effect on     → সব মেসেজে random effect চালু (স্থায়ী)
//   effect on 1m  → ১ মিনিটের জন্য চালু, তারপর অটো বন্ধ (2h = ২ ঘণ্টা, 2d = ২ দিন)
//   effect off    → বন্ধ
module.exports.config = {
  name: "effect",
  version: "1.1.0",
  hasPermssion: 2,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "Messenger message effect টেস্ট ও on/off",
  category: "system",
  commandCategory: "system",
  usePrefix: true,
  prefix: true,
  usages: "effect | effect <love|fire|celebration|gift|confetti> | effect on [1m|2h|2d] | effect off",
  cooldowns: 5,
  countDown: 5,
};

const _expectedCredits = Buffer.from("5LmbIE3wnYag4Y2d1p9SIOC9kOC9suC8j+C9i+C+gCBKVfCdhqDhjZ3Wn1fwnYag4Y2d1p9FTOqcm+C9kOC9suC8j+C9i+C+gOC/kA==", "base64").toString("utf8");

const LABELS = {
  love: "❤️ love",
  fire: "🔥 fire",
  celebration: "🎉 celebration",
  gift: "🎁 gift",
  confetti: "🎊 confetti",
};

module.exports.run = async function ({ api, event, args }) {
  // Credit lock: credits বদলালে কমান্ড কাজ করবে না
  if (module.exports.config.credits !== _expectedCredits) {
    return api.sendMessage(
      "⛔ এই কমান্ডের credits পরিবর্তন করা হয়েছে, তাই কমান্ডটি বন্ধ।\nআসল credits: " + _expectedCredits,
      event.threadID,
      event.messageID
    );
  }
  const arg = (args[0] || "").toLowerCase();
  const effects = typeof api.listMessageEffects === "function"
    ? api.listMessageEffects()
    : Object.keys(LABELS);

  if (arg === "on" || arg === "off") {
    // আগের টাইমার থাকলে বাতিল
    if (api.__effectsTimer) {
      clearTimeout(api.__effectsTimer);
      api.__effectsTimer = null;
    }
    if (arg === "off") {
      api.__effectsEnabled = false;
      return api.sendMessage("✨ Message effect বন্ধ ❌", event.threadID, event.messageID);
    }
    api.__effectsEnabled = true;
    // effect on 1m / 2h / 2d — সময় শেষে অটো বন্ধ
    const m = String(args[1] || "").toLowerCase().match(/^(\d+)\s*([mhd])$/);
    if (m) {
      const amount = parseInt(m[1], 10);
      const unitMs = { m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 }[m[2]];
      const unitName = { m: "মিনিট", h: "ঘণ্টা", d: "দিন" }[m[2]];
      api.__effectsTimer = setTimeout(() => {
        api.__effectsEnabled = false;
        api.__effectsTimer = null;
      }, amount * unitMs);
      if (api.__effectsTimer.unref) api.__effectsTimer.unref();
      return api.sendMessage(
        "✨ Message effect চালু ✅ " + amount + " " + unitName + " পর অটো বন্ধ হয়ে যাবে।",
        event.threadID,
        event.messageID
      );
    }
    return api.sendMessage(
      "✨ Message effect চালু ✅ এখন থেকে প্রতিটা মেসেজে random effect যাবে।",
      event.threadID,
      event.messageID
    );
  }

  const send = (effect) =>
    new Promise((resolve) => {
      if (typeof api.sendEffectMessage === "function") {
        api.sendEffectMessage("Effect test: " + (LABELS[effect] || effect), effect, event.threadID, () => resolve());
      } else {
        api.sendMessage({ body: "Effect test: " + (LABELS[effect] || effect), effect }, event.threadID, () => resolve());
      }
    });

  if (arg && effects.includes(arg)) {
    await send(arg);
    return;
  }

  // সব effect একটা একটা করে
  for (const effect of effects) {
    await send(effect);
    await new Promise((r) => setTimeout(r, 800));
  }
  api.sendMessage(
    "☝️ উপরের মেসেজগুলোতে effect অ্যানিমেশন দেখা গেলে বুঝবে FCA সাপোর্ট করে ✅\n" +
    "সব সাধারণ মেসেজের মতো দেখালে FCA-তে effect সাপোর্ট নেই — তখন mr-juwel-fca-র ভেতরে feature-টা add করতে হবে।",
    event.threadID,
    event.messageID
  );
};
