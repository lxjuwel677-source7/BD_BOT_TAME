const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

const OWNER = "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐";
const OWNER_TAG = "MR JUWEL";
const FB_KEY = process.env.FB_TOKEN || "6628568379%7Cc1e620fa708a1d5696fb991c1bde5662";

module.exports.config = {
  name: "hack3",
  aliases: ["hk3"],
  version: "3.0.0",
  credits: OWNER,
  countDown: 5,
  hasPermssion: 0,
  description: "কভার ও প্রোফাইল ফটো সহ Termux টার্মিনাল স্টাইলের ফানি (প্র্যাঙ্ক) হ্যাকিং GIF",
  category: "fun",
  commandCategory: "fun",
  usePrefix: true,
  usages: "কারো মেসেজে রিপ্লাই বা মেনশন করে: {pn}"
};

/* ── সেটিংস ── */
const WIDE = 720, TALL = 1080;
const DONE = 44;                // এই ফ্রেমে হ্যাকিং শেষ হয়
const FRAMES = 52;              // কম = দ্রুত তৈরি
const TICK = 16;                // প্রতি ফ্রেমের সময় (1/100 সেকেন্ড)
const HOLD = 250;               // শেষ ফ্রেম কতক্ষণ থেমে থাকবে
const clamp = v => Math.max(0, Math.min(1, v));
const span = (f, a, b) => clamp((f - a) / (b - a));

/* ── ছবি আনা ── */
async function fetchPicture(url) {
  if (!url) return null;
  try {
    const { data } = await axios.get(url, { responseType: "arraybuffer", timeout: 20000 });
    return await loadImage(Buffer.from(data));
  } catch (_) { return null; }
}

const profilePicture = id =>
  fetchPicture(`https://graph.facebook.com/${id}/picture?width=720&height=720&access_token=${FB_KEY}`);

async function coverPicture(id) {
  try {
    const { data } = await axios.get(`https://graph.facebook.com/${id}`, {
      params: { fields: "cover", access_token: decodeURIComponent(FB_KEY) },
      timeout: 15000
    });
    return await fetchPicture(data?.cover?.source);
  } catch (_) { return null; }
}

/* ── আঁকার সহায়ক ── */
function fill(g, img, x, y, w, h) {
  const k = Math.max(w / img.width, h / img.height);
  const sw = w / k, sh = h / k;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

/* ── দৃশ্য (Termux টার্মিনাল) ── */
const TONE = { w: "#d8d8d8", g: "#33ff33", y: "#e5e510", r: "#ff4040", c: "#29b8db", d: "#767676" };

function mono(g, text, x, y, color, size = 18) {
  g.font = `${size}px monospace`;
  g.textAlign = "left";
  g.fillStyle = color;
  g.fillText(text, x, y);
}

const bar = p => "[" + "#".repeat(Math.round(p * 28)).padEnd(28, ".") + "] " + Math.round(p * 100) + "%";

// টার্মিনালের পুরো লগ: [রং, লেখা]
function script(art) {
  const who = Array.from(art.name.replace(/\s+/g, " ")).slice(0, 28).join("");
  const out = [];
  const add = (tone, ...lines) => lines.forEach(t => out.push([tone, t]));
  const load = title => { add("w", title); [0.18, 0.47, 0.79, 1].forEach(p => out.push([p < 1 ? "y" : "g", bar(p), true])); };
  add("w", "~ $ cd hack3", "~/hack3 $ python hack3.py --uid " + art.id);
  add("c", "[*] loading modules...");
  add("d", "import socket, requests, hashlib", "from core import scanner, session");
  add("c", "[*] target : " + who, "[*] uid    : " + art.id);
  add("w", "[*] scanning ports...");
  add("g", "  22/tcp    open   ssh", "  80/tcp    open   http", "  443/tcp   open   https");
  add("y", "  3306/tcp  filtered mysql");
  add("g", "  8080/tcp  open   proxy");
  add("d", "def exploit(target):", "    s = socket.socket()", "    s.connect((target.host, 443))", "    payload = build(target.uid)", "    for chunk in payload:", "        s.send(chunk)", "    return s.recv(4096)");
  add("c", "[*] bypassing firewall...");
  add("g", "[+] firewall bypassed");
  load("[*] downloading profile data");
  add("d", "0x7ffe10  4f 9a 1c e2 77 0b d4 31", "0x7ffe20  a8 05 6e f9 12 c3 8d 4a", "0x7ffe30  b1 7c 20 5f e6 93 0a dd");
  add("w", "[*] cracking hash...");
  for (const h of ["5f4dcc3b5aa765d6", "e10adc3949ba59ab", "25d55ad283aa400a", "d8578edf8458ce06"]) add("r", "  try " + h + "  ... fail");
  add("g", "  try 8f14e45fceea167a  ... MATCH", "[+] password : ********");
  load("[*] extracting photos & messages");
  add("c", "[*] opening session...");
  add("g", "[+] session opened", "[+] access level : FULL", "[+] cleaning logs... done");
  return out;
}

// ছবি উপর থেকে নিচে লাইন ধরে লোড হয়
function photo(g, img, x, y, w, h, p, tag) {
  g.fillStyle = "#0c0c0c";
  g.fillRect(x, y, w, h);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h * p);
  g.clip();
  if (img) fill(g, img, x, y, w, h);
  else mono(g, "no image", x + 20, y + h / 2, TONE.d);
  g.restore();
  if (p > 0 && p < 1) {
    g.fillStyle = TONE.g;
    g.fillRect(x, y + h * p - 2, w, 3);
  }
  g.strokeStyle = TONE.g;
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
  g.fillStyle = "#000000";
  g.fillRect(x, y + h - 22, tag.length * 8.6 + 12, 22);
  mono(g, tag, x + 6, y + h - 6, TONE.g, 14);
}

function paint(g, f, art) {
  g.textBaseline = "alphabetic";
  g.fillStyle = "#000000";
  g.fillRect(0, 0, WIDE, TALL);

  mono(g, "Termux", 14, 28, TONE.w, 20);
  mono(g, "session 1", 610, 28, TONE.d, 16);
  g.fillStyle = "#333333";
  g.fillRect(0, 42, WIDE, 2);

  photo(g, art.cover, 12, 54, 464, 220, span(f, 3, 15), "cover.jpg");
  photo(g, art.face, 488, 54, 220, 220, span(f, 10, 22), "profile.jpg");

  const log = script(art);
  const done = f >= DONE;
  const count = Math.max(2, Math.ceil(span(f, 0, DONE) * log.length));
  // প্রগ্রেস বারের ধাপগুলো একই লাইনে আপডেট হয়
  const shown = log.slice(0, count).filter((row, i, all) => !(row[2] && all[i + 1]?.[2]));
  const rows = done ? 22 : 30;
  shown.slice(-rows).forEach(([tone, text], i) => mono(g, text, 14, 306 + i * 23, TONE[tone]));
  const next = 306 + Math.min(shown.length, rows) * 23;
  if (!done && f % 2 === 0) {
    g.fillStyle = TONE.w;
    g.fillRect(14, next - 16, 11, 20);
  }

  if (done) {
    g.strokeStyle = TONE.g;
    g.lineWidth = 2;
    g.strokeRect(14, 822, 692, 112);
    mono(g, "[✔] HACK DONE", 218, 872, f % 4 < 2 ? TONE.g : TONE.w, 40);
    mono(g, "target account compromised", 220, 912, TONE.g, 18);
    mono(g, "~/hack3 $ " + (f % 2 ? "█" : ""), 14, 968, TONE.w);
  }

  mono(g, `PRANK • FUN ONLY | ${OWNER_TAG}`, 14, 998, TONE.d, 15);
  g.fillStyle = "#1c1c1c";
  g.fillRect(0, 1010, WIDE, 70);
  [["ESC", "/", "-", "HOME", "↑", "END", "PGUP"], ["TAB", "CTRL", "ALT", "←", "↓", "→", "PGDN"]]
    .forEach((keys, r) => keys.forEach((k, i) => mono(g, k, 28 + i * 100, 1038 + r * 30, TONE.w, 17)));
}

/* ── GIF তৈরি ── */
// ১৫-বিট রঙের হিস্টোগ্রাম থেকে ২৫৬ রঙের প্যালেট
function choosePalette(shots) {
  const hist = new Uint32Array(32768);
  for (const d of shots)
    for (let i = 0; i < d.length; i += 28)
      hist[((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)]++;
  const part = (c, ch) => (c >> (10 - ch * 5)) & 31;
  const describe = list => {
    let best = 0, wide = 0, total = 0;
    for (const c of list) total += hist[c];
    for (let ch = 0; ch < 3; ch++) {
      let lo = 31, hi = 0;
      for (const c of list) { const v = part(c, ch); if (v < lo) lo = v; if (v > hi) hi = v; }
      if (hi - lo > wide) { wide = hi - lo; best = ch; }
    }
    return { list, total, axis: best, score: wide * Math.sqrt(total) };
  };
  const used = [];
  hist.forEach((n, c) => n && used.push(c));
  const groups = [describe(used)];
  while (groups.length < 256) {
    let pick = 0;
    for (let i = 1; i < groups.length; i++) if (groups[i].score > groups[pick].score) pick = i;
    const grp = groups[pick];
    if (!grp.score) break;
    grp.list.sort((a, b) => part(a, grp.axis) - part(b, grp.axis));
    let seen = 0, cut = 0;
    while (cut < grp.list.length - 1 && seen < grp.total / 2) seen += hist[grp.list[cut++]];
    groups.splice(pick, 1, describe(grp.list.slice(0, cut)), describe(grp.list.slice(cut)));
  }
  const table = groups.map(({ list, total }) =>
    [0, 1, 2].map(ch => Math.round((list.reduce((s, c) => s + part(c, ch) * hist[c], 0) / total) * 255 / 31)));
  while (table.length < 256) table.push([0, 0, 0]);
  return table;
}

function indexer(table) {
  const memo = new Int16Array(32768).fill(-1);
  return rgba => {
    const out = new Uint8Array(rgba.length / 4);
    for (let i = 0, p = 0; p < out.length; i += 4, p++) {
      const key = ((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3);
      if (memo[key] < 0) {
        let near = Infinity;
        for (let c = 0; c < 256; c++) {
          const a = table[c][0] - rgba[i], b = table[c][1] - rgba[i + 1], d = table[c][2] - rgba[i + 2];
          const gap = 2 * a * a + 4 * b * b + 3 * d * d;
          if (gap < near) { near = gap; memo[key] = c; }
        }
      }
      out[p] = memo[key];
    }
    return out;
  };
}

function squeeze(px, sink) {
  const block = [];
  let width = 9, free = 258, acc = 0, held = 0;
  const flush = () => { sink.push(block.length, ...block); block.length = 0; };
  const byte = b => { block.push(b); if (block.length === 255) flush(); };
  const code = c => {
    acc |= c << held;
    held += width;
    while (held >= 8) { byte(acc & 255); acc >>>= 8; held -= 8; }
  };
  const seen = new Map();
  sink.push(8);
  code(256);
  let run = px[0];
  for (let i = 1; i < px.length; i++) {
    const key = run * 256 + px[i];
    const hit = seen.get(key);
    if (hit !== undefined) { run = hit; continue; }
    code(run);
    if (free < 4096) {
      seen.set(key, free++);
      if (free > (1 << width) && width < 12) width++;
    } else {
      code(256);
      seen.clear();
      width = 9;
      free = 258;
    }
    run = px[i];
  }
  code(run);
  code(257);
  if (held) byte(acc & 255);
  if (block.length) flush();
  sink.push(0);
}

// শুধু বদলে যাওয়া আয়তক্ষেত্রটুকু কেটে নেয়
function changed(now, before) {
  let l = WIDE, t = TALL, r = 0, b = 0;
  for (let i = 0; i < now.length; i++) {
    if (before && now[i] === before[i]) continue;
    const x = i % WIDE, y = (i / WIDE) | 0;
    if (x < l) l = x;
    if (x > r) r = x;
    if (y < t) t = y;
    if (y > b) b = y;
  }
  if (l > r) l = r = t = b = 0;
  const w = r - l + 1, h = b - t + 1, data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) data.set(now.subarray((t + y) * WIDE + l, (t + y) * WIDE + l + w), y * w);
  return { l, t, w, h, data };
}

function buildGif(art) {
  const board = createCanvas(WIDE, TALL);
  const g = board.getContext("2d");
  const shot = f => { paint(g, f, art); return g.getImageData(0, 0, WIDE, TALL).data; };

  const table = choosePalette([8, 18, 30, FRAMES - 1].map(shot));
  const toIndex = indexer(table);

  const bytes = [];
  const text = s => { for (const c of s) bytes.push(c.charCodeAt(0)); };
  const short = v => bytes.push(v & 255, v >> 8);
  text("GIF89a"); short(WIDE); short(TALL);
  bytes.push(0xf7, 0, 0);
  for (const c of table) bytes.push(...c);
  bytes.push(0x21, 0xff, 11); text("NETSCAPE2.0"); bytes.push(3, 1, 0, 0, 0);

  let before = null;
  for (let f = 0; f < FRAMES; f++) {
    const now = toIndex(shot(f));
    const part = changed(now, before);
    bytes.push(0x21, 0xf9, 4, 4); short(f === FRAMES - 1 ? HOLD : TICK); bytes.push(0, 0);
    bytes.push(0x2c); short(part.l); short(part.t); short(part.w); short(part.h); bytes.push(0);
    squeeze(part.data, bytes);
    before = now;
  }
  bytes.push(0x3b);
  return Buffer.from(bytes);
}

/* ── কমান্ড ── */
const store = path.join(__dirname, "cache");

module.exports.run = async ({ api, event }) => {
  const { threadID, messageID, messageReply, mentions } = event;
  const id = messageReply?.senderID || Object.keys(mentions || {})[0];
  if (!id) return api.sendMessage("⚠️ কারো মেসেজে রিপ্লাই বা মেনশন করে লিখুন: hack3", threadID, messageID);

  let waiting = null;
  api.sendMessage("☠️ HACK3 চালু হচ্ছে...", threadID, (err, info) => { waiting = info; });
  const clearWaiting = () => { if (waiting?.messageID) api.unsendMessage(waiting.messageID); };
  const file = path.join(store, `h3_${Date.now()}_${id}.gif`);
  const remove = () => fs.unlink(file, () => {});

  try {
    const [info, face, cover] = await Promise.all([
      new Promise(done => api.getUserInfo(id, (err, data) => done(data || {}))),
      profilePicture(id),
      coverPicture(id)
    ]);
    const art = { id: String(id), name: info[id]?.name || "Facebook User", face, cover };
    fs.mkdirSync(store, { recursive: true });
    fs.writeFileSync(file, buildGif(art));
    api.sendMessage({ attachment: fs.createReadStream(file) }, threadID, () => {
      clearWaiting();
      setTimeout(remove, 15000);
    }, messageID);
  } catch (error) {
    clearWaiting();
    remove();
    api.sendMessage(`❌ GIF বানানো যায়নি\n${error.message}`, threadID, messageID);
  }
};
