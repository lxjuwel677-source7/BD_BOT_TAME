// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/shims.js
//
// অনেক কমান্ড https://graph.facebook.com/<uid>/picture থেকে ছবি আনে। হোয়াটসঅ্যাপে সেটা
// কাজ করে না, তাই axios ও request-এর এই লিংক লোকাল সার্ভারে (WhatsApp প্রোফাইল ছবি) ঘুরিয়ে দেওয়া হয়।
// ══════════════════════════════════════════════
"use strict";
const Module = require("module");

const RE = /^https?:\/\/graph\.facebook\.com\/(?:v\d+\.\d+\/)?(\d+)\/picture/i;

function rewrite(url) {
  if (typeof url !== "string" || !global.waLocalPort) return url;
  const m = RE.exec(url);
  return m ? `http://127.0.0.1:${global.waLocalPort}/avatar/${m[1]}` : url;
}

function patchAxios(axios) {
  if (!axios || axios.__waPatched) return axios;
  try {
    axios.interceptors.request.use((config) => {
      if (config && config.url) config.url = rewrite(config.url);
      return config;
    });
    Object.defineProperty(axios, "__waPatched", { value: true });
  } catch (_) {}
  return axios;
}

function patchRequest(request) {
  if (typeof request !== "function" || request.__waPatched) return request;
  const fix = (args) => {
    if (typeof args[0] === "string") args[0] = rewrite(args[0]);
    else if (args[0] && typeof args[0] === "object") {
      if (args[0].url) args[0] = Object.assign({}, args[0], { url: rewrite(args[0].url) });
      else if (args[0].uri && typeof args[0].uri === "string") args[0] = Object.assign({}, args[0], { uri: rewrite(args[0].uri) });
    }
    return args;
  };
  const proxy = new Proxy(request, {
    apply: (t, thisArg, args) => Reflect.apply(t, thisArg, fix(args)),
    get: (t, prop, recv) => {
      if (prop === "__waPatched") return true;
      const v = Reflect.get(t, prop, recv);
      if (["get", "post", "put", "head", "del", "delete", "patch"].includes(prop) && typeof v === "function") {
        return (...args) => v.apply(t, fix(args));
      }
      return v;
    }
  });
  return proxy;
}

function install() {
  if (global.__waShimsInstalled) return;
  global.__waShimsInstalled = true;
  const original = Module.prototype.require;
  Module.prototype.require = function (request) {
    const exported = original.apply(this, arguments);
    try {
      if (request === "axios") return patchAxios(exported);
      if (request === "request") return patchRequest(exported);
    } catch (_) {}
    return exported;
  };
}

module.exports = { install, rewrite };
