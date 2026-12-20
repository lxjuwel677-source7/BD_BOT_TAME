// sing — কমান্ড দিলেই সরাসরি পুরো গানটা MP3 অডিও হিসেবে পাঠায় (কোনো তালিকা/সিলেক্ট নেই)
// credits: 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// শুধু এই ফাইলটা Script/commands/sing.js-এ বসালেই হবে — FCA/adapter-এ কিছু বদলাতে হবে না।
//
// কীভাবে কাজ করে:
//  - sing <গানের নাম> দিলেই সাথে সাথে সরাসরি গান যাবে, ৫টার তালিকা আসবে না
//  - স্পিড মোড: 48kbps ছোট ফাইল, Saavn আগে, ধীর CDN হলে সাথে সাথে অন্য লিংক,
//    একই গান আবার চাইলে মেমরি থেকে সাথে সাথে — লক্ষ্য ১-২ সেকেন্ড
//  - দুটোই fail হলে JUWEL নিজের API দিয়ে পাঠায় (ওটা গান বানাতে একটু সময় নেয়)
//  - সব API fail হলে "API ERROR — Please Call JUWEL BOSS" notice যাবে
const https = require("https");

// ===== JUWEL নিজের Song API =====
const JUWEL_API = "https://juwel-song-api-1.onrender.com/api/song";
// ⚠️ তোমার API-র key এখানে বসাও (key ছাড়া API "ভুল key" error দেয়)
//    অথবা হোস্টে JUWEL_SONG_API_KEY নামে env variable সেট করো
const JUWEL_API_KEY = process.env.JUWEL_SONG_API_KEY || "";

// স্পিডের জন্য 48kbps: ফাইল অর্ধেক সাইজ (~1-1.5MB), তাই ১-২ সেকেন্ডে যায়
// ভালো কোয়ালিটি চাইলে "96kbps" করে দাও (তবে একটু ধীর হবে)
const QUALITY = "48kbps";

// একই গান আবার চাইলে ক্যাশ থেকে সাথে সাথে যাবে
const songCache = new Map(); // query -> { track, time }
const audioCache = new Map(); // query -> { track, buffer, time } (গানটা মেমরিতে রাখা)
const CACHE_TTL = 10 * 60 * 1000;

module.exports.config = {
  name: "sing",
  version: "4.1.0",
  aliases: ["music", "play"],
  hasPermssion: 0,
  credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
  description: "কমান্ড দিলেই সরাসরি পুরো গান MP3 অডিও হিসেবে পাঠায়",
  category: "media",
  commandCategory: "media",
  usePrefix: true,
  prefix: true,
  usages: "sing <গানের নাম>",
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
function getJson(url, timeoutMs = 8000, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json", ...headers } },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          let json = null;
          try { json = JSON.parse(data); } catch (_) {}
          if (res.statusCode !== 200) {
            const msg = (json && (json.error || json.message)) || ("HTTP " + res.statusCode);
            return reject(new Error(String(msg)));
          }
          if (!json) return reject(new Error("API JSON দেয়নি"));
          if (json.error || json.success === false) {
            return reject(new Error(String(json.error || json.message || "API error")));
          }
          resolve(json);
        });
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

function decodeHtml(s) {
  return String(s || "")
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function parseDuration(v) {
  if (typeof v === "number") return v;
  const parts = String(v || "").split(":").map(Number);
  if (parts.length > 1 && parts.every((n) => !isNaN(n))) {
    return parts.reduce((a, n) => a * 60 + n, 0);
  }
  return Number(v) || 0;
}

function fmtDuration(sec) {
  if (!sec) return "";
  const m = Math.floor(sec / 60);
  const s = String(Math.floor(sec % 60)).padStart(2, "0");
  return `${m}:${s}`;
}

function extOf(url, fallback) {
  const m = String(url || "").split("?")[0].match(/\.(mp3|m4a|aac|ogg|opus)$/i);
  return m ? "." + m[1].toLowerCase() : fallback;
}

// ---------- YouTube-এ প্রথম ভিডিওটা খোঁজা (JUWEL API + YouTube API দুটোই ব্যবহার করে) ----------
let diptoBase = null;
async function getDiptoBase() {
  if (!diptoBase) {
    const json = await getJson(
      "https://raw.githubusercontent.com/Mostakim0978/D1PT0/refs/heads/main/baseApiUrl.json"
    );
    diptoBase = json.api;
  }
  return diptoBase;
}

const ytFirstCache = new Map(); // query -> Promise<{id,title,artist,duration}>
function getYouTubeFirst(query) {
  const key = query.toLowerCase();
  if (ytFirstCache.has(key)) return ytFirstCache.get(key);
  const promise = (async () => {
    // আগে yt-search (বটে আছেই, দ্রুত), না হলে dipto API
    try {
      const yts = require("yt-search");
      const res = await Promise.race([
        yts(query),
        new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 2800)),
      ]);
      const v = res.videos && res.videos[0];
      if (v && v.videoId) {
        return {
          id: v.videoId,
          title: v.title,
          artist: (v.author && v.author.name) || "",
          duration: v.seconds || parseDuration(v.timestamp),
        };
      }
    } catch (_) {}
    const base = await getDiptoBase();
    const list = await getJson(`${base}/ytFullSearch?songName=${encodeURIComponent(query)}`, 15000);
    if (!Array.isArray(list) || !list.length || !list[0].id) throw new Error("no results");
    const first = list[0];
    return {
      id: first.id,
      title: first.title,
      artist: (first.channel && first.channel.name) || "",
      duration: parseDuration(first.time),
    };
  })();
  ytFirstCache.set(key, promise);
  promise.catch(() => ytFirstCache.delete(key));
  if (ytFirstCache.size > 50) ytFirstCache.delete(ytFirstCache.keys().next().value);
  return promise;
}

// ---------- API 3 (backup): JUWEL নিজের Song API ----------
// এই API গানের নাম নেয় না, YouTube ভিডিও ID নেয়: /api/song?id=<videoId>&key=<key>
// reply: { author: "MR JUWEL", title: "...", download_url: "https://...mp3" }
async function searchJuwel(query) {
  if (!JUWEL_API_KEY) throw new Error("JUWEL API key বসানো নেই");
  const video = await getYouTubeFirst(query);
  const url = `${JUWEL_API}?id=${encodeURIComponent(video.id)}&key=${encodeURIComponent(JUWEL_API_KEY)}`;
  const json = await getJson(url, 60000); // Render ঘুমিয়ে থাকলে + গান বানাতে সময় লাগতে পারে
  const dl = json.download_url || json.downloadUrl || json.url || json.link;
  if (!dl) throw new Error("JUWEL API গানের লিংক দেয়নি");
  return [{
    title: decodeHtml(json.title || video.title || query),
    artist: video.artist || "",
    duration: video.duration || 0,
    url: dl,
    ext: extOf(dl, ".mp3"),
  }];
}

// ---------- API 1: Saavn (সবচেয়ে দ্রুত) ----------
function normalizeSaavn(r) {
  const downloads = Array.isArray(r.downloadUrl) ? r.downloadUrl : [];
  const pick =
    downloads.find((d) => d.quality === QUALITY) ||
    downloads.find((d) => d.quality === "160kbps") ||
    downloads[downloads.length - 1];
  const url = pick && (pick.url || pick.link);
  // কিছু API ভুল/এনক্রিপ্টেড ডাউনলোড লিংক দেয় যেগুলো 404 হয় — সেগুলো বাদ
  if (!url || !/aac\.saavncdn\.com\/\d+\/[0-9a-f]{32}_/.test(url)) return null;
  // একই গানের অন্য কোয়ালিটির লিংক — প্রথমটা ধীর হলে এগুলো দিয়ে চেষ্টা হবে
  const altUrls = downloads
    .map((d) => d.url || d.link)
    .filter((u) => u && u !== url && /aac\.saavncdn\.com\/\d+\/[0-9a-f]{32}_/.test(u));
  const artist =
    (r.artists && Array.isArray(r.artists.primary)
      ? r.artists.primary.map((a) => a.name).join(", ")
      : r.primaryArtists || r.artist || "");
  return {
    title: decodeHtml(r.name || r.song || r.title || "Unknown"),
    artist: decodeHtml(artist),
    duration: Number(r.duration) || 0,
    url,
    altUrls,
    ext: ".m4a",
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
    `https://saavn.sumit.co/api/search/songs?query=${q}&limit=3`,
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${q}`,
  ];
  const results = await Promise.any(
    apis.map(async (url) => {
      const json = await getJson(url, 5000);
      const list = (json.data && json.data.results) || json.results || [];
      const tracks = list.map(normalizeSaavn).filter(Boolean);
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

// ---------- API 2: YouTube (dipto API) ----------
async function searchYouTube(query) {
  const [video, base] = await Promise.all([getYouTubeFirst(query), getDiptoBase()]);
  const dl = await getJson(`${base}/ytDl3?link=${video.id}&format=mp3`, 20000);
  if (!dl.downloadLink) throw new Error("no download link");
  return [{
    title: video.title,
    artist: video.artist,
    duration: video.duration,
    url: dl.downloadLink,
    ext: ".mp3",
  }];
}

// ---------- গান পাঠানো ----------
// ডাউনলোড শেষের অপেক্ষা না করে স্ট্রিম আকারে সরাসরি পাঠানো (সবচেয়ে দ্রুত)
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

// স্ট্রিম খুলে প্রথম ডেটা আসা পর্যন্ত অপেক্ষা — CDN ধীর হলে দ্রুত বাদ দিয়ে পরের লিংক ধরি
function openStreamFast(url, firstByteTimeoutMs = 1500) {
  return openStream(url).then(
    (stream) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          stream.destroy();
          reject(new Error("slow CDN"));
        }, firstByteTimeoutMs);
        stream.once("data", (chunk) => {
          clearTimeout(timer);
          stream.unshift(chunk);
          resolve(stream);
        });
        stream.once("error", (e) => {
          clearTimeout(timer);
          reject(e);
        });
      })
  );
}

async function sendSong(api, event, track) {
  let stream = null;
  let lastErr = null;
  for (const url of [track.url, ...(track.altUrls || [])]) {
    try {
      stream = await openStreamFast(url);
      break;
    } catch (e) {
      lastErr = e;
    }
  }
  if (!stream) throw lastErr || new Error("audio download failed");
  const safeName = track.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "song";
  stream.path = safeName + (track.ext || ".mp3");
  const label = track.title + (track.artist ? " — " + track.artist : "");
  const dur = fmtDuration(track.duration);
  await new Promise((resolve, reject) => {
    let done = false;
    const ok = () => { if (!done) { done = true; resolve(); } };
    const bad = (e) => { if (!done) { done = true; reject(e); } };
    stream.on("error", bad);
    api.sendMessage(
      { body: "🎵 " + label + (dur ? "\n⏱ " + dur : ""), attachment: stream },
      event.threadID,
      (err) => (err ? bad(err) : ok()),
      event.messageID
    );
  });
}

function react(api, emoji, messageID) {
  try { api.setMessageReaction(emoji, messageID, () => {}); } catch (_) {}
}

// কয়েকটা API একসাথে চালিয়ে যেটা আগে গান দেয় সেটা পাঠায়;
// পাঠানো গেলে track, সব fail হলে null
async function trySources(api, event, sources) {
  let pending = sources.map((p, i) => ({
    i,
    promise: p.then(
      (tracks) => ({ i, tracks }),
      (err) => ({ i, err })
    ),
  }));
  while (pending.length) {
    const winner = await Promise.race(pending.map((e) => e.promise));
    pending = pending.filter((e) => e.i !== winner.i);
    if (winner.err || !winner.tracks || !winner.tracks.length) continue;
    for (const track of winner.tracks.slice(0, 3)) {
      try {
        await sendSong(api, event, track);
        return track;
      } catch (_) {
        // এই লিংকটা fail — পরের গান / পরের API দিয়ে চেষ্টা চলবে
      }
    }
  }
  return null;
}

function finish(api, event, cacheKey, track) {
  songCache.set(cacheKey, { track, time: Date.now() });
  if (songCache.size > 50) songCache.delete(songCache.keys().next().value);
  cacheAudioInBackground(cacheKey, track);
  react(api, "✅", event.messageID);
}

// YouTube fallback-টা ১ সেকেন্ড পরে শুরু হয়, যাতে প্রথমে পুরো স্পিড Saavn-এ যায়
function searchYouTubeDelayed(query) {
  return new Promise((resolve) => setTimeout(resolve, 1000)).then(() => searchYouTube(query));
}

// গান পাঠানোর পর পেছনে অডিওটা মেমরিতে রেখে দিই — একই গান আবার চাইলে
// সার্চ/ডাউনলোড ছাড়াই সাথে সাথে যাবে
function cacheAudioInBackground(cacheKey, track) {
  if (audioCache.has(cacheKey)) return;
  (async () => {
    const stream = await openStream(track.url);
    const chunks = [];
    let size = 0;
    for await (const c of stream) {
      size += c.length;
      if (size > 4 * 1024 * 1024) return; // বড় ফাইল মেমরিতে রাখি না
      chunks.push(c);
    }
    audioCache.set(cacheKey, { track, buffer: Buffer.concat(chunks), time: Date.now() });
    if (audioCache.size > 15) audioCache.delete(audioCache.keys().next().value);
  })().catch(() => {});
}

async function sendSongBuffer(api, event, track, buffer) {
  const { Readable } = require("stream");
  const stream = Readable.from(buffer);
  const safeName = track.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "song";
  stream.path = safeName + (track.ext || ".mp3");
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

// বট চালু হওয়ার সময় API গুলোকে একবার জাগিয়ে রাখি, যাতে প্রথম কমান্ডেই দ্রুত উত্তর আসে
setTimeout(() => {
  getJson("https://saavn.sumit.co/api/search/songs?query=a&limit=1", 8000).catch(() => {});
  getDiptoBase().catch(() => {});
  getJson(JUWEL_API, 30000).catch(() => {}); // Render-এর ঘুম ভাঙানো (key ছাড়া error দিলেও জেগে উঠবে)
}, 100);

// ---------- command ----------
module.exports.run = async function ({ api, event, args }) {
  if (!creditOk()) return creditBlock(api, event);

  // পুরনো অভ্যাসে sing now / sing list লিখলেও সরাসরি গানই যাবে
  const firstWord = (args[0] || "").toLowerCase();
  if (["now", "fast", "direct", "list"].includes(firstWord)) args = args.slice(1);

  const query = args.join(" ").trim();
  if (!query) {
    return api.sendMessage(
      "🎵 গানের নাম দাও, সরাসরি গান পাঠিয়ে দেব।\nউদাহরণ: sing pal pal jeena",
      event.threadID,
      event.messageID
    );
  }

  react(api, "⏳", event.messageID); // সাথে সাথে রিঅ্যাকশন, যাতে বোঝা যায় কাজ চলছে
  const cacheKey = query.toLowerCase();

  // গানটা মেমরিতে থাকলে সার্চ/ডাউনলোড ছাড়াই সাথে সাথে পাঠাই
  const cachedAudio = audioCache.get(cacheKey);
  if (cachedAudio && Date.now() - cachedAudio.time < CACHE_TTL) {
    try {
      await sendSongBuffer(api, event, cachedAudio.track, cachedAudio.buffer);
      react(api, "✅", event.messageID);
      return;
    } catch (_) {
      audioCache.delete(cacheKey);
    }
  }

  // ক্যাশে লিংক থাকলে সাথে সাথে পাঠাই; লিংক মরে গেলে নিচে নতুন করে খুঁজবে
  const cached = songCache.get(cacheKey);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    try {
      await sendSong(api, event, cached.track);
      react(api, "✅", event.messageID);
      return;
    } catch (_) {
      songCache.delete(cacheKey);
    }
  }

  // দ্রুত ২টা API একসাথে চালাই — যেটা আগে গান দেয় সেটাই পাঠাই,
  // একটা fail হলে পরেরটা দিয়ে পাঠাই (ব্যবহারকারী এরর দেখে না)
  const sentFast = await trySources(api, event, [searchSaavn(query), searchYouTubeDelayed(query)]);
  if (sentFast) return finish(api, event, cacheKey, sentFast);

  // দ্রুত দুটোই fail — এবার JUWEL নিজের API দিয়ে চেষ্টা
  const sentJuwel = await trySources(api, event, [searchJuwel(query)]);
  if (sentJuwel) return finish(api, event, cacheKey, sentJuwel);

  // সব API fail — notice
  react(api, "❌", event.messageID);
  return api.sendMessage(
    "⚠️ API ERROR ⚠️\n" +
      "❌ “" + query + "” গানটা এখন পাঠানো যাচ্ছে না, সব API fail করেছে।\n" +
      "📞 Please Call JUWEL BOSS 👑\n" +
      "━━━━━━━━━━━━━━\n👑 Credits: " + CREDITS,
    event.threadID,
    event.messageID
  );
};
