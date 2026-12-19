"use strict";
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// Version : 5.5.0
// Project : 🤖 MR JUWEL Telegram Bot — Made by MR JUWEL (বিডি বট টিম / BD Bot Team)
/**
 * SILENT MODE (প্রতি গ্রুপ): যে গ্রুপে চালু, সেখানে বট বন্ধের মতো —
 * শুধু বট-অ্যাডমিনের (ADMIN_IDS) সবকিছু চলে; সাধারণ মেম্বারের কমান্ড, অটো-রিপ্লাই, জয়েন/লিভ, রিঅ্যাকশন সব বন্ধ।
 */
const fs = require("fs");
const path = require("path");
const { AsyncLocalStorage } = require("async_hooks");
const FILE = path.join(__dirname, "..", "data", "silent.json");
const als = new AsyncLocalStorage();
let state = { threads: {} };
try { const s = JSON.parse(fs.readFileSync(FILE, "utf8")); if (s && s.threads) state.threads = s.threads; } catch (_) {}
const save = () => { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(state, null, 2)); } catch (e) { console.log("[SILENT] save error:", e.message); } };
const isAdmin = (id) => (global.config.ADMINBOT || []).map(String).includes(String(id));
const isActive = (tid) => !!state.threads[String(tid)];
function set(tid, on, by) { if (on) state.threads[String(tid)] = { by: by ? String(by) : null, at: new Date().toISOString() }; else delete state.threads[String(tid)]; save(); }
const runAsAdmin = (fn) => als.run({ adminBypass: true }, fn);
const inAdminContext = () => !!(als.getStore() || {}).adminBypass;
/** বটের পাঠানো মেসেজ silent গ্রুপে আটকায় (অ্যাডমিন-কনটেক্সট বাদে) */
function guardApi(api) {
  if (api.__silentGuarded) return api;
  const orig = api.sendMessage;
  api.sendMessage = function (...a) {
    const tid = a[1];
    if ((typeof tid === "string" || typeof tid === "number") && isActive(tid) && !inAdminContext()) return Promise.resolve({ silenced: true });
    return orig.apply(this, a);
  };
  Object.defineProperty(api, "__silentGuarded", { value: true, enumerable: false });
  return api;
}
/** silent থাকলে সাধারণ ইউজারের ইভেন্ট বাদ; অ্যাডমিনেরটা অ্যাডমিন-কনটেক্সটে চলে */
function dispatch(tid, actor, fn) {
  if (!isActive(tid)) return fn();
  if (!isAdmin(actor)) return null;
  return runAsAdmin(fn);
}
module.exports = { isActive, isAdmin, set, runAsAdmin, inAdminContext, guardApi, dispatch, list: () => Object.keys(state.threads) };
