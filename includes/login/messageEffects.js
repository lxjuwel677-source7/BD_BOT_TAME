// messageEffects.js — বটের প্রতিটা টেক্সট মেসেজে random Messenger effect
// (love ❤️ / fire 🔥 / celebration 🎉 / gift 🎁 / confetti)
//
// fcaAdapter-এর normalizeApi থেকে attach হয়। FCA প্যাকেজ বদলাতে হয় না —
// তবে effect আসলেই দেখা যাবে কিনা সেটা নির্ভর করে mr-juwel-fca engine
// sendMessage-এর `effect` ফিল্ড সাপোর্ট করে কিনা তার উপর। সাপোর্ট না করলে
// মেসেজ স্বাভাবিকভাবেই যাবে, কোনো এরর হবে না।
//
// বন্ধ করতে: env MESSAGE_EFFECTS=off, অথবা effect কমান্ড দিয়ে on/off
const credits = "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐";
const _expectedCredits = Buffer.from("5LmbIE3wnYag4Y2d1p9SIOC9kOC9suC8j+C9i+C+gCBKVfCdhqDhjZ3Wn1fwnYag4Y2d1p9FTOqcm+C9kOC9suC8j+C9i+C+gOC/kA==", "base64").toString("utf8");
const EFFECTS = ["love", "fire", "celebration", "gift", "confetti"];

// ============================================================
// যেসব কমান্ডে effect কাজ করবে না, সেগুলোর নাম এখানে লেখো।
// উদাহরণ: baby কমান্ডে effect না চাইলে একটা "" এর ভেতরে "baby" লেখো।
// (ফাইলের নাম লিখবে, .js ছাড়া — যেমন baby.js হলে শুধু "baby")
// ============================================================
const EXCLUDED_COMMANDS = [
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
];

// কোন কমান্ড থেকে মেসেজটা যাচ্ছে সেটা বের করা
function currentCommand() {
  const stack = new Error().stack || "";
  const m = stack.match(/commands[\\/]([\w-]+)\.js/);
  return m ? m[1].toLowerCase() : null;
}
function isExcluded() {
  const cmd = currentCommand();
  if (!cmd) return false;
  return EXCLUDED_COMMANDS.some(
    (name) => name && String(name).trim().toLowerCase().replace(/\.js$/, "") === cmd
  );
}

let lastEffect = null;
function nextEffect() {
  let e;
  do {
    e = EFFECTS[Math.floor(Math.random() * EFFECTS.length)];
  } while (EFFECTS.length > 1 && e === lastEffect);
  lastEffect = e;
  return e;
}

function attachMessageEffects(api, logger) {
  const log = typeof logger === "function" ? logger : () => {};
  // Credit lock: credits বদলালে feature কাজ করবে না
  if (credits !== _expectedCredits) {
    log("⛔ credits পরিবর্তন করা হয়েছে, message effect বন্ধ। আসল credits: " + _expectedCredits, "[ EFFECT ]");
    return api;
  }
  if (api.__effectsAttached) return api;
  api.__effectsAttached = true;
  api.__effectsEnabled = process.env.MESSAGE_EFFECTS !== "off";

  const originalSend = api.sendMessage.bind(api);
  api.sendMessage = function sendMessageWithEffect(message, ...rest) {
    try {
      // কোনো নির্দিষ্ট মেসেজে effect না চাইলে: sendMessage({ body, effect: "none" })
      if (message && typeof message === "object" && message.effect === "none") {
        const { effect, textEffect, ...plain } = message;
        message = plain;
      } else if (api.__effectsEnabled && !isExcluded()) {
        if (typeof message === "string" && message.trim()) {
          const effect = nextEffect();
          message = { body: message, effect, textEffect: effect };
        } else if (
          message && typeof message === "object" &&
          typeof message.body === "string" && message.body.trim() &&
          !message.attachment && !message.sticker && !message.emoji &&
          !message.effect && !message.textEffect
        ) {
          const effect = nextEffect();
          message = { ...message, effect, textEffect: effect };
        }
      }
    } catch (_) {}
    return originalSend(message, ...rest);
  };

  // নির্দিষ্ট effect দিয়ে পাঠানোর helper (effect কমান্ড টেস্টে ব্যবহার করে)
  api.sendEffectMessage = function sendEffectMessage(body, effect, threadID, callback) {
    return originalSend({ body, effect, textEffect: effect }, threadID, callback);
  };
  api.listMessageEffects = () => [...EFFECTS];

  log("Message effects: random effect on every text message " +
    (api.__effectsEnabled ? "ON" : "OFF"), "[ EFFECT ]");
  return api;
}

module.exports = { attachMessageEffects, EFFECTS };
