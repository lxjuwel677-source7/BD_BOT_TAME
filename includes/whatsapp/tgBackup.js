// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/tgBackup.js
//
// WhatsApp সেশন নিজে নিজে ব্যাকআপ/রিস্টোর — আপনার আগে থেকে দেওয়া Telegram অ্যালার্ট বট
// (config.json → JUWEL_ALERT: TG_TOKEN + TG_CHAT) ব্যবহার করে। নতুন কিছু সেট করতে হয় না।
// সেশনটা ওই চ্যাটে ফাইল হিসেবে যায় ও পিন হয়; রিডিপ্লয়ের পর বট পিন করা ফাইল থেকে ফেরত আনে।
// ══════════════════════════════════════════════
"use strict";
const https = require("https");
const fs = require("fs");
const path = require("path");

function creds() {
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "config.json"), "utf8")).JUWEL_ALERT || {}; } catch (_) {}
  const token = process.env.JUWEL_TG_TOKEN || cfg.TG_TOKEN;
  const chat = process.env.JUWEL_TG_CHAT || cfg.TG_CHAT;
  return token && chat ? { token: String(token), chat: String(chat) } : null;
}

function request(url, { method = "GET", headers = {}, body = null } = {}, asBuffer = false) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers, timeout: 30000 }, (r) => {
      const chunks = [];
      r.on("data", (c) => chunks.push(c));
      r.on("end", () => {
        const buf = Buffer.concat(chunks);
        if (asBuffer) return r.statusCode === 200 ? resolve(buf) : reject(new Error("HTTP " + r.statusCode));
        try { resolve(JSON.parse(buf.toString("utf8"))); } catch (e) { reject(e); }
      });
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

const api = (c, method, payload) =>
  request(`https://api.telegram.org/bot${c.token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {})
  });

async function save(text) {
  const c = creds();
  if (!c) return false;
  const boundary = "----juwel" + Date.now();
  const part = (name, val) => `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${val}\r\n`;
  const head = part("chat_id", c.chat) + part("caption", "#WA_SESSION backup (গোপন — কাউকে দেবেন না)") + part("disable_notification", "true") +
    `--${boundary}\r\nContent-Disposition: form-data; name="document"; filename="wa-session.txt"\r\nContent-Type: text/plain\r\n\r\n`;
  const body = Buffer.concat([Buffer.from(head), Buffer.from(text), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await request(`https://api.telegram.org/bot${c.token}/sendDocument`, {
    method: "POST",
    headers: { "Content-Type": "multipart/form-data; boundary=" + boundary, "Content-Length": body.length },
    body
  });
  if (!res.ok) throw new Error("sendDocument: " + (res.description || "failed"));
  try { await api(c, "pinChatMessage", { chat_id: c.chat, message_id: res.result.message_id, disable_notification: true }); } catch (_) {}
  return true;
}

async function load() {
  const c = creds();
  if (!c) return null;
  const chat = await api(c, "getChat", { chat_id: c.chat });
  const doc = chat && chat.ok && chat.result && chat.result.pinned_message && chat.result.pinned_message.document;
  if (!doc || doc.file_name !== "wa-session.txt") return null;
  const f = await api(c, "getFile", { file_id: doc.file_id });
  if (!f.ok) return null;
  const buf = await request(`https://api.telegram.org/file/bot${c.token}/${f.result.file_path}`, {}, true);
  return buf.toString("utf8");
}

module.exports = { save, load, creds };
