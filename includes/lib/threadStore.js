// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/lib/threadStore.js — গ্রুপ-ভিত্তিক সেটিংস (warn, mute, antidelete) Threads.data-তে রাখে।
// মেসেজ আসার প্রতিবার DB না ছুঁয়ে ক্যাশ থেকে পড়ে; লেখার সময় DB থেকে নতুন করে পড়ে শুধু নিজের অংশ বদলায়,
// তাই antiflood/antilink-এর মতো অন্য কমান্ডের সেটিং মুছে যায় না।
"use strict";

const cache = new Map();

async function get(Threads, threadID) {
  const id = String(threadID);
  if (cache.has(id)) return cache.get(id);
  let data = {};
  try {
    const rec = await Threads.getData(id);
    if (rec && rec.data && typeof rec.data === "object") data = rec.data;
  } catch (_) {}
  cache.set(id, data);
  return data;
}

async function update(Threads, threadID, mutate) {
  const id = String(threadID);
  let data = {};
  try {
    const rec = await Threads.getData(id);
    if (rec && rec.data && typeof rec.data === "object") data = rec.data;
  } catch (_) {}
  const out = mutate(data);
  if (out === false) return data;
  cache.set(id, data);
  try { await Threads.setData(id, { data }); } catch (e) { console.log("[threadStore] save failed:", e && e.message); }
  try { global.data.threadData.set(id, data); } catch (_) {}
  return data;
}

module.exports = { get, update };
