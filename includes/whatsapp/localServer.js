// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/localServer.js
//
// শুধু 127.0.0.1-এ চলা ছোট HTTP সার্ভার (বাইরে থেকে ধরা যায় না):
//   GET /avatar/<id>   → ইউজারের (বা গ্রুপের) WhatsApp প্রোফাইল ছবি
//                        (কমান্ডের graph.facebook.com/<uid>/picture লিংক এখানে ঘুরে আসে — shims.js দেখুন)
//   GET /media/<msgID> → পাওয়া মেসেজের ছবি/ভিডিও/অডিও/ফাইল (ডিক্রিপ্ট করে)
//                        (কমান্ড event.messageReply.attachments[0].url দিয়ে ডাউনলোড করতে পারে)
// ══════════════════════════════════════════════
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const S = require("./state");
const { fetchBuffer, MIME_EXT } = require("./media");

const DEFAULT_AVATAR = path.join(__dirname, "..", "..", "assets", "wa-default-avatar.png");

let server = null;
let port = 0;

const avatarCache = new Map(); // id → { at, buf, type }
const AVATAR_TTL = 10 * 60 * 1000;
const mediaCache = new Map(); // msgID → { at, buf, mime }
const MEDIA_TTL = 3 * 60 * 1000;

function trimCache(map, ttl, max) {
  const now = Date.now();
  for (const [k, v] of map) if (now - v.at > ttl) map.delete(k);
  while (map.size > max) map.delete(map.keys().next().value);
}

function readDefaultAvatar() {
  try { return fs.readFileSync(DEFAULT_AVATAR); } catch (_) { return null; }
}

async function getAvatar(id, getSock, strict) {
  const hit = avatarCache.get(id);
  if (hit && Date.now() - hit.at < AVATAR_TTL) return hit;
  const sock = getSock();
  let found = null;
  if (sock) {
    const jid = S.jidFromId(id);
    for (const kind of ["image", "preview"]) {
      try {
        const url = await sock.profilePictureUrl(jid, kind);
        if (url) {
          const r = await fetchBuffer(url);
          found = { at: Date.now(), buf: r.buffer, type: String(r.contentType || "image/jpeg").split(";")[0] };
          break;
        }
      } catch (_) {}
    }
  }
  if (!found) {
    if (strict) return null;
    const buf = readDefaultAvatar();
    if (!buf) return null;
    found = { at: Date.now(), buf, type: "image/png" };
  }
  avatarCache.set(id, found);
  trimCache(avatarCache, AVATAR_TTL, 300);
  return found;
}

async function getMedia(msgID, getSock) {
  const hit = mediaCache.get(msgID);
  if (hit && Date.now() - hit.at < MEDIA_TTL) return hit;
  const entry = S.getMsg(msgID);
  if (!entry) throw new Error("message not in cache");
  const sock = getSock();
  const { downloadMediaMessage } = require("@whiskeysockets/baileys");
  const buf = await downloadMediaMessage(
    { key: entry.key, message: entry.message },
    "buffer",
    {},
    { logger: require("pino")({ level: "silent" }), reuploadRequest: sock && sock.updateMediaMessage }
  );
  const { unwrap } = require("./events");
  const inner = unwrap(entry.message);
  const node = inner.imageMessage || inner.videoMessage || inner.audioMessage || inner.documentMessage || inner.stickerMessage || inner.ptvMessage || {};
  const found = { at: Date.now(), buf, mime: node.mimetype || "application/octet-stream", name: node.fileName || "" };
  mediaCache.set(msgID, found);
  trimCache(mediaCache, MEDIA_TTL, 30);
  return found;
}

function start(getSock) {
  if (server) return Promise.resolve(port);
  return new Promise((resolve, reject) => {
    server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, "http://127.0.0.1");
        const parts = u.pathname.split("/").filter(Boolean);
        if (parts[0] === "avatar" && parts[1]) {
          const a = await getAvatar(decodeURIComponent(parts[1]), getSock, u.searchParams.get("strict") === "1");
          if (!a) { res.writeHead(404); return res.end("no avatar"); }
          res.writeHead(200, { "Content-Type": a.type, "Content-Length": a.buf.length });
          return res.end(a.buf);
        }
        if (parts[0] === "media" && parts[1]) {
          const m = await getMedia(decodeURIComponent(parts[1]), getSock);
          const ext = MIME_EXT[m.mime] || "bin";
          res.writeHead(200, {
            "Content-Type": m.mime,
            "Content-Length": m.buf.length,
            "Content-Disposition": `inline; filename="${m.name || "file." + ext}"`
          });
          return res.end(m.buf);
        }
        res.writeHead(404);
        res.end("not found");
      } catch (e) {
        res.writeHead(500);
        res.end(String((e && e.message) || e));
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      port = server.address().port;
      global.waLocalPort = port;
      resolve(port);
    });
  });
}

const mediaUrl = (id) => (port ? `http://127.0.0.1:${port}/media/${encodeURIComponent(id)}` : "");
const avatarUrl = (id, strict) => (port ? `http://127.0.0.1:${port}/avatar/${encodeURIComponent(id)}${strict ? "?strict=1" : ""}` : "");

module.exports = { start, mediaUrl, avatarUrl, getPort: () => port };
