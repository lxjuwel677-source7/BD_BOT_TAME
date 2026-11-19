// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/login/login.js — হোয়াটসঅ্যাপ লগইন (Facebook FCA-র জায়গায়)
// Main.js আগের মতোই এই ফাইল require করে: login({appState}, (err, api) => ...)
// ══════════════════════════════════════════════
const logger = require("../../utils/log");

module.exports = function whatsappLogin(loginData, callback) {
  require("../whatsapp/client")
    .start()
    .then((api) => {
      logger("WhatsApp API ready (Pairing/connection চলছে...)", "[ LOGIN ]");
      if (typeof callback === "function") callback(null, api);
    })
    .catch((err) => {
      logger("WhatsApp login failed: " + (err && err.message), "error");
      if (typeof callback === "function") callback(err);
    });
};
