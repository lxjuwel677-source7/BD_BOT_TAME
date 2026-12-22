// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/lib/wautil.js — কমান্ডে কাজে লাগার ছোট হেল্পার (টার্গেট খোঁজা, নাম, অ্যাডমিন চেক)
"use strict";

/** রিপ্লাই / মেনশন / UID থেকে টার্গেট আইডিগুলো */
function targetsOf(event, args) {
  const out = [];
  if (event.messageReply && event.messageReply.senderID) out.push(String(event.messageReply.senderID));
  if (event.mentions) out.push(...Object.keys(event.mentions).map(String));
  out.push(...(args || []).filter((a) => /^\d{8,}$/.test(a)).map(String));
  return [...new Set(out)];
}

async function nameOf(api, uid) {
  uid = String(uid);
  try {
    const n = global.data && global.data.userName && global.data.userName.get(uid);
    if (n) return n;
  } catch (_) {}
  try {
    const info = await api.getUserInfo([uid]);
    const n = info && info[uid] && info[uid].name;
    if (n) return n;
  } catch (_) {}
  return uid;
}

function protectedIds(api) {
  const cfg = global.config || {};
  let bot = "";
  try { bot = String(api.getCurrentUserID()); } catch (_) {}
  return new Set([bot, ...(cfg.ADMINBOT || []).map(String), ...(cfg.DEVELOPER || []).map(String)].filter(Boolean));
}

async function groupAdminIds(api, threadID) {
  try {
    const info = await api.getThreadInfo(threadID);
    return (info.adminIDs || []).map((a) => String(a.id || a));
  } catch (_) {
    return null; // জানা যায়নি
  }
}

async function botIsAdmin(api, threadID) {
  const admins = await groupAdminIds(api, threadID);
  if (!admins) return false;
  let bot = "";
  try { bot = String(api.getCurrentUserID()); } catch (_) {}
  return admins.includes(bot);
}

module.exports = { targetsOf, nameOf, protectedIds, groupAdminIds, botIsAdmin };
