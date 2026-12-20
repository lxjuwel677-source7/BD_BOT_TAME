// credits: 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
const logger = require("../../utils/log");
const credits = "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐";
const _expectedCredits = Buffer.from("5LmbIE3wnYag4Y2d1p9SIOC9kOC9suC8j+C9i+C+gCBKVfCdhqDhjZ3Wn1fwnYag4Y2d1p9FTOqcm+C9kOC9suC8j+C9i+C+gOC/kA==", "base64").toString("utf8");

function normalizeApi(api) {
  if (!api || typeof api !== "object") return api;
  if (api.__normalized) return api;
  api.__normalized = true;

  if (typeof api.listenMqtt !== "function" && typeof api.listen === "function") {
    api.listenMqtt = function listenMqttCompat(callback) {
      logger(
        "FCA version exposes legacy listen(); aliased as listenMqtt() for compatibility.",
        "[ LOGIN ]"
      );
      return api.listen(callback);
    };
  }

  if (typeof api.setOptions !== "function") {
    api.setOptions = function setOptionsCompat(options) {
      logger(
        "FCA version missing setOptions(); using no-op shim.",
        "[ LOGIN ]"
      );
    };
  }

  if (typeof api.getAppState !== "function") {
    api.getAppState = function getAppStateCompat() {
      logger(
        "FCA version missing getAppState(); using no-op shim.",
        "[ LOGIN ]"
      );
      return null;
    };
  }

  if (typeof api.listenMqtt === "function") {
    const originalListenMqtt = api.listenMqtt;
    api.listenMqtt = function safeListenMqtt(callback) {
      try {
        const handle = originalListenMqtt.call(api, callback);
        if (typeof handle === "function") {
          const fn = handle;
          fn.stop = fn;
          fn.stopListening = fn;
          fn.end = fn;
          fn.close = fn;
          return fn;
        }
        if (handle && typeof handle === "object") {
          const stopper = handle.stopListening || handle.stop || handle.end || handle.close || (() => {});
          handle.stop = handle.stop || stopper;
          handle.stopListening = handle.stopListening || stopper;
          handle.end = handle.end || stopper;
          handle.close = handle.close || stopper;
          return handle;
        }
        return {
          stop: () => {},
          stopListening: () => {},
          end: () => {},
          close: () => {}
        };
      } catch (e) {
        logger(`listenMqtt error: ${e.message}`, "error");
        throw e;
      }
    };
  }

  // Message effects: প্রতিটা টেক্সট মেসেজে random effect (love/fire/celebration/gift/confetti)
  try {
    // Credit lock: credits বদলালে message effect চালু হবে না
    if (credits !== _expectedCredits) throw new Error("credits changed");
    const { attachMessageEffects } = require("./messageEffects");
    attachMessageEffects(api, logger);
  } catch (e) {
    logger(`Message effects attach failed: ${e.message}`, "[ EFFECT ]");
  }

  return api;
}

module.exports = { normalizeApi };
