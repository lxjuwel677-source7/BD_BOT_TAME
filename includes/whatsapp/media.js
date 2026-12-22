// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/media.js
//
// মিরাই কমান্ডের attachment (fs.createReadStream / axios stream / Buffer / পাথ / URL)
// → হোয়াটসঅ্যাপ (Baileys) মেসেজ কনটেন্টে রূপান্তর।
// ══════════════════════════════════════════════
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");

const MAX_BYTES = 120 * 1024 * 1024;

const EXT_MIME = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska", "3gp": "video/3gpp",
  mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", aac: "audio/aac",
  pdf: "application/pdf", zip: "application/zip", txt: "text/plain", json: "application/json",
  apk: "application/vnd.android.package-archive", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
};
const MIME_EXT = {
  "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp",
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm",
  "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/wav": "wav",
  "application/pdf": "pdf", "application/zip": "zip"
};

function streamToBuffer(stream, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    const finish = (err, val) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      err ? reject(err) : resolve(val);
    };
    const timer = setTimeout(() => finish(new Error("attachment stream timeout")), timeoutMs);
    stream.on("data", (c) => {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c);
      size += b.length;
      if (size > MAX_BYTES) {
        try { stream.destroy(); } catch (_) {}
        return finish(new Error("attachment too large"));
      }
      chunks.push(b);
    });
    stream.on("end", () => finish(null, Buffer.concat(chunks)));
    stream.on("error", (e) => finish(e));
    stream.on("close", () => finish(null, Buffer.concat(chunks)));
  });
}

function fetchBuffer(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    const lib = String(url).startsWith("https") ? https : http;
    const req = lib.get(url, { timeout: 30000, headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume();
        return resolve(fetchBuffer(new URL(res.headers.location, url).toString(), redirects - 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error("HTTP " + res.statusCode));
      }
      streamToBuffer(res).then((b) => resolve({ buffer: b, contentType: res.headers["content-type"] || "" }), reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

function sniff(buf) {
  if (!buf || buf.length < 4) return null;
  const hex4 = buf.slice(0, 4).toString("hex");
  if (hex4.startsWith("ffd8ff")) return "image/jpeg";
  if (hex4 === "89504e47") return "image/png";
  if (buf.slice(0, 3).toString("ascii") === "GIF") return "image/gif";
  if (buf.slice(0, 4).toString("ascii") === "RIFF" && buf.length > 12) {
    const t = buf.slice(8, 12).toString("ascii");
    if (t === "WEBP") return "image/webp";
    if (t === "WAVE") return "audio/wav";
  }
  if (buf.length > 12 && buf.slice(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.slice(8, 12).toString("ascii");
    if (brand.startsWith("M4A")) return "audio/mp4";
    if (brand === "qt  ") return "video/quicktime";
    return "video/mp4";
  }
  if (hex4 === "1a45dfa3") return "video/webm";
  if (buf.slice(0, 4).toString("ascii") === "OggS") return "audio/ogg";
  if (buf.slice(0, 3).toString("ascii") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  if (buf.slice(0, 4).toString("ascii") === "%PDF") return "application/pdf";
  if (buf.slice(0, 2).toString("ascii") === "PK") return "application/zip";
  return null;
}

function extOf(name) {
  const m = /\.([A-Za-z0-9]{2,5})(?:[?#].*)?$/.exec(String(name || ""));
  return m ? m[1].toLowerCase() : "";
}

/**
 * যেকোনো attachment আইটেম → { buffer, mime, fileName }
 */
async function resolveAttachment(item) {
  if (item == null) throw new Error("empty attachment");
  let buffer = null;
  let hintName = "";
  let hintMime = "";

  if (Buffer.isBuffer(item)) {
    buffer = item;
  } else if (typeof item === "string") {
    if (/^https?:\/\//i.test(item)) {
      const r = await fetchBuffer(item);
      buffer = r.buffer;
      hintMime = String(r.contentType).split(";")[0].trim();
      hintName = item.split("?")[0];
    } else {
      buffer = await fs.promises.readFile(item);
      hintName = item;
    }
  } else if (item && typeof item.pipe === "function") {
    hintName = item.path || item.filename || item.name || "";
    if (item.headers && item.headers["content-type"]) hintMime = String(item.headers["content-type"]).split(";")[0].trim();
    buffer = await streamToBuffer(item);
  } else if (item && item.buffer && Buffer.isBuffer(item.buffer)) {
    buffer = item.buffer;
    hintName = item.fileName || item.filename || "";
    hintMime = item.mimetype || item.mime || "";
  } else if (item && item.data && Buffer.isBuffer(item.data)) {
    buffer = item.data;
    hintName = item.fileName || "";
  } else {
    throw new Error("unsupported attachment type: " + typeof item);
  }

  if (!buffer || !buffer.length) throw new Error("attachment is empty");

  const sniffed = sniff(buffer);
  const byExt = EXT_MIME[extOf(hintName)];
  let mime = sniffed || (hintMime && hintMime !== "application/octet-stream" ? hintMime : "") || byExt || "application/octet-stream";

  // HTML/টেক্সট এরর পেজ ডাউনলোড হয়ে গেলে ছবি/ভিডিও হিসেবে পাঠানো ঠিক না
  const head = buffer.slice(0, 64).toString("utf8").trim().toLowerCase();
  if (!sniffed && (head.startsWith("<!doctype html") || head.startsWith("<html"))) {
    throw new Error("attachment is an HTML page, not a media file");
  }

  let base = path.basename(String(hintName || "").split("?")[0]);
  const ext = MIME_EXT[mime] || extOf(base) || "bin";
  if (!base || !/\.[A-Za-z0-9]{2,5}$/.test(base)) base = "file." + ext;
  return { buffer, mime, fileName: base };
}

/** resolveAttachment-এর ফলাফল → Baileys sendMessage কনটেন্ট */
function toContent(att, caption) {
  const { buffer, mime, fileName } = att;
  const cap = caption ? { caption } : {};
  // GIF-এর বাইটস আসল mp4 নয়, তাই ভিডিও হিসেবে না পাঠিয়ে ছবি (image/gif) হিসেবে পাঠানো হয়
  if (mime.startsWith("image/")) return { content: { image: buffer, mimetype: mime, ...cap } };
  if (mime.startsWith("video/")) return { content: { video: buffer, mimetype: mime === "video/x-matroska" ? "video/mp4" : mime, ...cap } };
  if (mime.startsWith("audio/")) return { content: { audio: buffer, mimetype: mime, ptt: false }, captionSeparate: true };
  return { content: { document: buffer, mimetype: mime, fileName, ...cap } };
}

module.exports = { streamToBuffer, fetchBuffer, sniff, resolveAttachment, toContent, EXT_MIME, MIME_EXT };
