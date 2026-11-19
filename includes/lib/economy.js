// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/lib/economy.js — কয়েন/ব্যালেন্সের কমন হেল্পার (balance, pay, work, slot, flip, dice, rps)
"use strict";

const fmt = (n) => Number(n || 0).toLocaleString("en-US");

async function ensure(Currencies, uid) {
  uid = String(uid);
  let c = await Currencies.getData(uid);
  if (!c) {
    await Currencies.createData(uid, { money: 0, exp: 0, data: {} });
    c = await Currencies.getData(uid);
  }
  return c;
}

async function balance(Currencies, uid) {
  return Number((await ensure(Currencies, uid)).money) || 0;
}

// n ধনাত্মক = যোগ, ঋণাত্মক = বিয়োগ (০-এর নিচে নামবে না)
async function add(Currencies, uid, n) {
  const c = await ensure(Currencies, uid);
  const m = Math.max(0, (Number(c.money) || 0) + n);
  await Currencies.setData(String(uid), { money: m });
  return m;
}

/** "500", "1,000", "2k", "1.5k", "all" → { ok, bet, err } */
function parseBet(arg, bal, opt = {}) {
  const min = opt.min || 10, max = opt.max || 1000000;
  let s = String(arg == null ? "" : arg).toLowerCase().replace(/,/g, "").trim();
  if (!s) return { ok: false, err: `বাজির পরিমাণ দিন (সর্বনিম্ন ${fmt(min)})` };
  let bet;
  if (s === "all" || s === "সব") bet = Math.min(bal, max);
  else {
    const m = s.match(/^(\d+(?:\.\d+)?)(k|m)?$/);
    if (!m) return { ok: false, err: "বাজির পরিমাণ সংখ্যায় দিন (যেমন 500, 2k, all)" };
    bet = Math.floor(Number(m[1]) * (m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : 1));
  }
  if (!Number.isFinite(bet) || bet < min) return { ok: false, err: `সর্বনিম্ন বাজি ${fmt(min)} কয়েন` };
  if (bet > max) return { ok: false, err: `সর্বোচ্চ বাজি ${fmt(max)} কয়েন` };
  if (bet > bal) return { ok: false, err: `আপনার ব্যালেন্স ${fmt(bal)} কয়েন — এত বাজি ধরা যাবে না` };
  return { ok: true, bet };
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

module.exports = { fmt, ensure, balance, add, parseBet, pick, rand };
