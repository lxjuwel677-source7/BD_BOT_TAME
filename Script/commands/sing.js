// sing — গান সার্চ করে পুরো গানটা সরাসরি অডিও (mp3/m4a) হিসেবে পাঠায়
// credits: 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// শুধু এই ফাইলটা Script/commands/sing.js-এ বসালেই হবে — FCA/adapter-এ কিছু বদলাতে হবে না।
//
// স্পিডের জন্য:
//  - ৩টা সার্চ API একসাথে চালিয়ে যেটা আগে উত্তর দেয় সেটাই নেয়
//  - গান ডাউনলোড শেষ হওয়ার অপেক্ষা না করে স্ট্রিম আকারে সরাসরি Messenger-এ আপলোড করে
//  - QUALITY 96kbps রাখা হয়েছে যাতে ২-৩ সেকেন্ডে যায়; ভালো কোয়ালিটি চাইলে
//    "160kbps" বা "320kbps" করে দাও (তবে পাঠাতে একটু বেশি সময় লাগবে)
const https = require("https");

const QUALITY = "96kbps"; // "96kbps" | "160kbps" | "320kbps"

// স্পিড: একই গান আবার সার্চ করলে ক্যাশ থেকে সাথে সাথে আসবে
const listCache = new Map(); // query -> { tracks, collage, time }
const CACHE_TTL = 10 * 60 * 1000;

module.exports.config = {
  name: "sing",
  version: "3.3.0",
  aliases: ["music", "play"],
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "গান সার্চ করে পুরো গান অডিও হিসেবে পাঠায়",
  category: "media",
  commandCategory: "media",
  usePrefix: true,
  prefix: true,
  usages: "sing <গানের নাম> (তালিকা থেকে বাছো) | sing now <গানের নাম> (সরাসরি)",
  cooldowns: 5,
  countDown: 5,
};


// ---------- credit lock ----------
// credits বদলালে কমান্ড কাজ করবে না
const CREDITS = Buffer.from("5LmbIE3wnYag4Y2d1p9SIOC9kOC9suC8j+C9i+C+gCBKVfCdhqDhjZ3Wn1fwnYag4Y2d1p9FTOqcm+C9kOC9suC8j+C9i+C+gOC/kA==", "base64").toString("utf8");
function creditOk() {
  return module.exports.config && module.exports.config.credits === CREDITS;
}
function creditBlock(api, event) {
  return api.sendMessage(
    "⛔ এই কমান্ডের credits পরিবর্তন করা হয়েছে, তাই কমান্ডটি বন্ধ আছে।\n👑 আসল Credits: " + CREDITS,
    event.threadID,
    event.messageID
  );
}

// ---------- helpers ----------
function getJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

function decodeHtml(s) {
  return String(s || "")
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function normalize(r) {
  const downloads = Array.isArray(r.downloadUrl) ? r.downloadUrl : [];
  const pick =
    downloads.find((d) => d.quality === QUALITY) ||
    downloads.find((d) => d.quality === "160kbps") ||
    downloads[downloads.length - 1];
  const url = pick && (pick.url || pick.link);
  // কিছু API ভুল/এনক্রিপ্টেড ডাউনলোড লিংক দেয় যেগুলো 404 হয় — সেগুলো বাদ
  if (!url || !/aac\.saavncdn\.com\/\d+\/[0-9a-f]{32}_/.test(url)) return null;
  const artist =
    (r.artists && Array.isArray(r.artists.primary)
      ? r.artists.primary.map((a) => a.name).join(", ")
      : r.primaryArtists || r.artist || "");
  const images = Array.isArray(r.image) ? r.image : [];
  const img = images.find((i) => i.quality === "500x500") || images[images.length - 1];
  return {
    image: img ? img.url || img.link || null : null,
    title: decodeHtml(r.name || r.song || r.title || "Unknown"),
    artist: decodeHtml(artist),
    duration: Number(r.duration) || 0, // সেকেন্ড
    url,
  };
}

function score(title, query) {
  const words = (s) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean));
  const t = words(title);
  const q = words(query);
  if (!q.size) return 0;
  let matched = 0;
  for (const w of q) if (t.has(w)) matched++;
  return matched / new Set([...q, ...t]).size;
}

async function searchSaavn(query) {
  const q = encodeURIComponent(query);
  const apis = [
    `https://saavn.sumit.co/api/search/songs?query=${q}&limit=5`,
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${q}`,
  ];
  const results = await Promise.any(
    apis.map(async (url) => {
      const json = await Promise.race([
        getJson(url, 6000),
        new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 6000)),
      ]);
      const list = (json.data && json.data.results) || json.results || [];
      const tracks = list.map(normalize).filter(Boolean);
      if (!tracks.length) throw new Error("no results");
      return tracks;
    })
  );
  // নামের মিল অনুযায়ী সাজাই, যাতে ঠিক গানটাই আগে আসে
  return results
    .map((t, i) => ({ t, i, s: score(t.title, query) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.t);
}


// তালিকার জন্য YouTube সার্চ (views, channel, কতদিন আগের — সবসহ)
async function searchYouTubeList(query) {
  try {
    const yts = require("yt-search");
    const res = await Promise.race([
      yts(query),
      new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 2800)),
    ]);
    const videos = (res.videos || []).slice(0, 5);
    if (videos.length) {
      return videos.map((v) => ({
        ytId: v.videoId,
        title: v.title,
        artist: (v.author && v.author.name) || "",
        duration: v.seconds || 0,
        views: v.views || 0,
        ago: v.ago || "",
        image: v.thumbnail || v.image || null,
        url: null,
      }));
    }
  } catch (_) {}
  // yt-search না থাকলে dipto API (views থাকবে না)
  if (!diptoBase) {
    const json = await getJson(
      "https://raw.githubusercontent.com/Mostakim0978/D1PT0/refs/heads/main/baseApiUrl.json"
    );
    diptoBase = json.api;
  }
  const list = await getJson(`${diptoBase}/ytFullSearch?songName=${encodeURIComponent(query)}`, 15000);
  if (!Array.isArray(list) || !list.length) throw new Error("no results");
  return list.slice(0, 5).map((v) => ({
    ytId: v.id,
    title: v.title,
    artist: (v.channel && v.channel.name) || "",
    duration: String(v.time || "0:00").split(":").map(Number).reduce((a, n) => a * 60 + (n || 0), 0),
    views: 0,
    ago: "",
    image: v.thumbnail || null,
    url: null,
  }));
}

function fmtViews(n) {
  if (!n) return "";
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B views";
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M views";
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K views";
  return n + " views";
}

// ৫টা রেজাল্ট এক ছবিতে (থাম্বনেইল + টাইটেল + চ্যানেল + views), song কমান্ডের মতো
async function makeCollage(tracks) {
  const { createCanvas, loadImage, registerFont } = require("canvas");
  const fs = require("fs");
  const path = require("path");
  try {
    const fontPath = path.join(__dirname, "cache", "Play-Bold.ttf");
    if (fs.existsSync(fontPath)) registerFont(fontPath, { family: "Play" });
  } catch (_) {}
  const W = 1000, ROW = 170, PAD = 18;
  const H = tracks.length * ROW + PAD * 2;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0f0f0f";
  ctx.fillRect(0, 0, W, H);

  const wrap = (text, x, y, maxW, lineH, maxLines) => {
    const words = String(text).split(/\s+/);
    let line = "", lines = 0;
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y); y += lineH; lines++;
        if (lines >= maxLines) return y;
        line = w;
      } else line = test;
    }
    if (line && lines < maxLines) { ctx.fillText(line, x, y); y += lineH; }
    return y;
  };

  // সব থাম্বনেইল একসাথে ডাউনলোড (আগে একটার পর একটা হতো — এটাই ছিল সবচেয়ে ধীর অংশ)
  const images = await Promise.all(
    tracks.map(async (t) => {
      if (!t.image) return null;
      try {
        const stream = await openStream(
          String(t.image).replace(/hq720|maxresdefault|sddefault/, "mqdefault")
        );
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        return await loadImage(Buffer.concat(chunks));
      } catch (_) { return null; }
    })
  );
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    const y = PAD + i * ROW;
    // নম্বর
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 30px Play, sans-serif";
    ctx.fillText(String(i + 1), PAD, y + 95);
    // থাম্বনেইল
    const tx = PAD + 45, tw = 260, th = 146;
    try {
      const img = images[i];
      if (!img) throw new Error("no thumb");
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(tx, y + 6, tw, th, 14);
      ctx.clip();
      ctx.drawImage(img, tx, y + 6, tw, th);
      ctx.restore();
    } catch (_) {
      ctx.fillStyle = "#222";
      ctx.fillRect(tx, y + 6, tw, th);
    }
    // duration badge
    if (t.duration) {
      const label = fmtDuration(t.duration);
      ctx.font = "bold 22px Play, sans-serif";
      const bw = ctx.measureText(label).width + 16;
      ctx.fillStyle = "rgba(0,0,0,0.8)";
      ctx.beginPath();
      ctx.roundRect(tx + tw - bw - 8, y + th - 34, bw, 30, 6);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(label, tx + tw - bw, y + th - 12);
    }
    // টাইটেল + চ্যানেল + views
    const ix = tx + tw + 24, iw = W - ix - PAD;
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 27px Play, sans-serif";
    let cy = wrap(t.title, ix, y + 42, iw, 34, 2);
    ctx.fillStyle = "#aaaaaa";
    ctx.font = "23px Play, sans-serif";
    if (t.artist) cy = wrap(t.artist, ix, cy + 6, iw, 30, 1);
    const meta = [fmtViews(t.views), t.ago].filter(Boolean).join("  •  ");
    if (meta) ctx.fillText(meta, ix, cy + 4);
  }
  return canvas.toBuffer("image/jpeg", { quality: 0.85 });
}

// Saavn-এ না পেলে YouTube (বটে আগেই ব্যবহৃত dipto API) দিয়ে পুরো mp3
let diptoBase = null;
async function searchYouTube(query) {
  if (!diptoBase) {
    const json = await getJson(
      "https://raw.githubusercontent.com/Mostakim0978/D1PT0/refs/heads/main/baseApiUrl.json"
    );
    diptoBase = json.api;
  }
  const list = await getJson(`${diptoBase}/ytFullSearch?songName=${encodeURIComponent(query)}`, 15000);
  if (!Array.isArray(list) || !list.length) throw new Error("no results");
  const first = list[0];
  const dl = await getJson(`${diptoBase}/ytDl3?link=${first.id}&format=mp3`, 20000);
  if (!dl.downloadLink) throw new Error("no download link");
  const parts = String(first.time || "0:00").split(":").map(Number);
  const duration = parts.reduce((acc, n) => acc * 60 + (n || 0), 0);
  return [{ title: first.title, artist: (first.channel && first.channel.name) || "", duration, url: dl.downloadLink, image: first.thumbnail || null }];
}

async function searchSong(query) {
  try {
    return await searchSaavn(query);
  } catch (_) {
    return searchYouTube(query);
  }
}

function fmtDuration(sec) {
  if (!sec) return "";
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

// ডাউনলোড না থামিয়ে সরাসরি স্ট্রিম আকারে পাঠানো (সবচেয়ে দ্রুত)
function openStream(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 5) {
        res.resume();
        return openStream(res.headers.location, redirects + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error("audio download failed: " + res.statusCode));
      }
      resolve(res);
    });
    req.setTimeout(20000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

async function sendSong(api, event, track) {
  const stream = await openStream(track.url);
  const safeName = track.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "song";
  stream.path = safeName + ".m4a";
  const label = track.title + (track.artist ? " — " + track.artist : "");
  const dur = fmtDuration(track.duration);
  await new Promise((resolve, reject) => {
    api.sendMessage(
      { body: "🎵 " + label + (dur ? "\n⏱ " + dur : ""), attachment: stream },
      event.threadID,
      (err) => (err ? reject(err) : resolve()),
      event.messageID
    );
  });
}

function react(api, emoji, messageID) {
  try { api.setMessageReaction(emoji, messageID, () => {}); } catch (_) {}
}

// ---------- command ----------
module.exports.run = async function ({ api, event, args }) {
  if (!creditOk()) return creditBlock(api, event);
  let listMode = true; // ডিফল্ট: ফটোসহ তালিকা, নম্বর reply দিয়ে বাছো
  const firstWord = (args[0] || "").toLowerCase();
  if (firstWord === "list") {
    args = args.slice(1);
  } else if (["now", "fast", "direct"].includes(firstWord)) {
    listMode = false; // sing now <নাম> → তালিকা ছাড়াই সরাসরি গান
    args = args.slice(1);
  }
  const query = args.join(" ").trim();
  if (!query) {
    return api.sendMessage(
      "🎵 গানের নাম দাও।\nউদাহরণ: sing pal pal jeena\nসরাসরি গান পেতে: sing now pal pal jeena",
      event.threadID,
      event.messageID
    );
  }

  react(api, "⏳", event.messageID); // সাথে সাথে রিঅ্যাকশন, যাতে বোঝা যায় কাজ চলছে
  let tracks;
  const cacheKey = query.toLowerCase();
  const cached = listMode ? listCache.get(cacheKey) : null;
  try {
    if (cached && Date.now() - cached.time < CACHE_TTL) {
      tracks = cached.tracks;
    } else {
      tracks = listMode ? await searchYouTubeList(query) : await searchSong(query);
    }
  } catch (e) {
    return api.sendMessage(
      "❌ “" + query + "” গানটা পেলাম না। নামটা ঠিক করে আবার চেষ্টা করো।",
      event.threadID,
      event.messageID
    );
  }

  if (!listMode) {
    // একটা লিংক 404 হলে পরেরটা, শেষে YouTube — ব্যবহারকারীকে এরর দেখাই না
    let lastErr = null;
    for (const track of tracks.slice(0, 3)) {
      try {
        await sendSong(api, event, track);
        react(api, "✅", event.messageID);
        return;
      } catch (e) { lastErr = e; }
    }
    try {
      const yt = await searchYouTube(query);
      await sendSong(api, event, yt[0]);
      react(api, "✅", event.messageID);
      return;
    } catch (e) { lastErr = e; }
    api.sendMessage("❌ গানটা পাঠাতে পারলাম না: " + String((lastErr && lastErr.message) || lastErr).slice(0, 120),
      event.threadID, event.messageID);
    return;
  }

  const shown = tracks.slice(0, 5);
  const header =
    "🎵 \"" + query + "\" এর রেজাল্ট\n\n" +
    "📩 গান পেতে এই মেসেজে রিপ্লাই করে 1-" + shown.length + " নম্বর লিখুন\n" +
    "⏰ ২ মিনিটের মধ্যে সিলেক্ট করুন\n" +
    "━━━━━━━━━━━━━━\n👑 Credits: " + CREDITS;
  const pushReply = (err, info) => {
    if (err || !info) return;
    // তালিকা পাঠানোর পর পেছনে অডিও লিংক তৈরি করে রাখি (সিলেক্টের সাথে সাথে গান)
    for (const t of shown) {
      if (!t.url && !t._audioPromise) {
        const clean = t.title.split("|")[0].replace(/\([^)]*\)|\[[^\]]*\]/g, "").trim();
        t._audioPromise = searchSaavn(clean || t.title)
          .then((found) => (found.length ? found[0] : null))
          .catch(() => null);
      }
    }
    global.client.handleReply.push({
      name: module.exports.config.name,
      messageID: info.messageID,
      author: event.senderID,
      tracks: shown,
    });
  };
  try {
    // এক ছবিতে সব রেজাল্ট (টেক্সট ছবির ভেতরেই)
    let buffer = cached && cached.collage;
    if (!buffer) {
      buffer = await makeCollage(shown);
      listCache.set(cacheKey, { tracks: shown, collage: buffer, time: Date.now() });
      if (listCache.size > 50) listCache.delete(listCache.keys().next().value);
    }
    const { Readable } = require("stream");
    const stream = Readable.from(buffer);
    stream.path = "results.jpg";
    api.sendMessage({ body: header, attachment: stream }, event.threadID, pushReply, event.messageID);
  } catch (_) {
    // canvas না থাকলে আগের মতো ফটো + টেক্সট আলাদা
    const lines = shown.map((t, i) =>
      `${i + 1}. ${t.title}${t.artist ? "\n    👤 " + t.artist : ""}${t.duration ? "  ⏱ " + fmtDuration(t.duration) : ""}${t.views ? "  👁 " + fmtViews(t.views) : ""}`
    );
    const thumbs = (await Promise.all(
      shown.map(async (t, i) => {
        if (!t.image) return null;
        try {
          const stream = await openStream(t.image);
          stream.path = "cover" + (i + 1) + ".jpg";
          stream.on("error", () => {});
          return stream;
        } catch (_) { return null; }
      })
    )).filter(Boolean);
    const body = header + "\n\n" + lines.join("\n\n");
    api.sendMessage(
      thumbs.length ? { body, attachment: thumbs } : body,
      event.threadID, pushReply, event.messageID
    );
  }
};

module.exports.handleReply = async function ({ api, event, handleReply }) {
  if (!creditOk()) return creditBlock(api, event);
  if (String(event.senderID) !== String(handleReply.author)) return;
  const choice = parseInt(String(event.body || "").trim(), 10);
  const track = handleReply.tracks[choice - 1];
  if (!track) {
    return api.sendMessage("১ থেকে " + handleReply.tracks.length + "-এর মধ্যে নম্বর দাও।",
      event.threadID, event.messageID);
  }
  try {
    let toSend = track;
    if (!toSend.url) {
      // YouTube তালিকা থেকে বাছা গান: আগে Saavn-এ খুঁজি (দ্রুত), না পেলে YouTube mp3
      const clean = track.title.split("|")[0].replace(/\([^)]*\)|\[[^\]]*\]/g, "").trim();
      try {
        const pre = track._audioPromise ? await track._audioPromise : null;
        if (pre) toSend = pre;
        else {
          const found = await searchSaavn(clean || track.title);
          if (found.length) toSend = found[0];
        }
      } catch (_) {}
      if (!toSend.url && track.ytId) {
        if (!diptoBase) {
          const json = await getJson(
            "https://raw.githubusercontent.com/Mostakim0978/D1PT0/refs/heads/main/baseApiUrl.json"
          );
          diptoBase = json.api;
        }
        const dl = await getJson(`${diptoBase}/ytDl3?link=${track.ytId}&format=mp3`, 20000);
        if (!dl.downloadLink) throw new Error("no download link");
        toSend = { ...track, url: dl.downloadLink };
      }
    }
    await sendSong(api, event, toSend);
    react(api, "✅", event.messageID);
    try { api.unsendMessage(handleReply.messageID); } catch (_) {}
  } catch (e) {
    api.sendMessage("❌ গানটা পাঠাতে পারলাম না: " + String(e.message || e).slice(0, 120),
      event.threadID, event.messageID);
  }
};