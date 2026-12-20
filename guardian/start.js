/**
 * Cookie Guardian — Credit: 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
 */
'use strict';
/**
 * বট + গার্ডিয়ান একসাথে।  চালান:  node guardian/start.js   (npm start-এর বদলে)
 *
 *  1. বট চালুর আগে একবার কুকি চেক/রিফ্রেশ (ফেল করলেও বট চালু হয়)
 *  2. Juwel.js চালায় — বটের আউটপুট হুবহু আগের মতোই দেখায়
 *  3. পিছনে প্রতি ~15 মিনিটে ব্রাউজার থেকে কুকি সিঙ্ক
 *  4. বটের লগে "সেশন মৃত" ধরা পড়লে সাথে সাথে রিফ্রেশ; তারপরও বট লগইন না করলে বট রিস্টার্ট
 */
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
// ব্রাউজার node_modules-এর ভেতরে রাখি — Render-এ ~/.cache রান-টাইমে থাকে না ("Executable doesn't exist" এর কারণ)
process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || '0';

// core/totp ফাইল মুছে ফেললেও বট যেন চালু হয় — তাই লোড ব্যর্থ হলে গার্ডিয়ান ছাড়াই বট চলবে
let core = null;
try {
  core = require('./core');
} catch (e) {
  console.error('[guardian] ⛔ গার্ডিয়ান ফাইল লোড হয়নি (' + (e && e.message) + ') — অটো-কুকি বন্ধ, বট সাধারণভাবে চালু হচ্ছে');
}

const CREDIT = '乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐';
const CREDIT_HASH = '8f74924e81a157abaf089d90717e48a4949617a7379d20a2df567cb0ab0dad81';
const _sha = (x) => require('crypto').createHash('sha256').update(String(x).normalize('NFC')).digest('hex');
const CREDIT_OK = !!core && _sha(CREDIT) === CREDIT_HASH && core.creditOk();
const cfg = core
  ? core.makeConfig()
  : { enabled: false, email: '', password: '', intervalMs: 0, log: (m) => console.log('[guardian] ' + m) };
const log = cfg.log;

// বটের লগে এগুলোর কোনো একটা এলে বুঝি কুকি মরে গেছে/ব্লক → ব্রাউজারে লগইন করে নতুন কুকি আনি
// (আগে শুধু [FATAL] ধরত, তাই "Login failed [UNKNOWN]: Error retrieving userID" ধরা পড়ত না)
const DEAD_RE = new RegExp(
  [
    'FATAL: Session',
    'Login failed \\[(?!NETWORK|TIMEOUT|RATE)',            // Login failed [FATAL] / [UNKNOWN] / ...
    'Fresh login failed \\[(?!NETWORK|TIMEOUT|RATE)',
    'Error retrieving userID',
    'Cookie missing, invalid or expired',
    'কুকি \\(appstate\\) নেই',
    'account_inactive',
    'sessionExpired',
    'not logged in'
  ].join('|'),
  'i'
);
const OK_RE = /Login complete|Session validated|Fresh login OK/i;
// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;]*m/g;

// ───────── কুকি Volume-এ ব্যাকআপ ─────────
// রিস্টার্ট/রিডিপ্লয়ে সার্ভারের ফাইল মুছে যায় → appstate.json আবার ফাঁকা → প্রতিবার নতুন লগইন → ফেসবুক ক্যাপচা চায়।
// Railway-তে Volume লাগালে কুকি সেখানে জমা থাকে, তাই রিস্টার্টের পর আর নতুন লগইন লাগে না।
const fs = require('fs');
const VOL_DIR = process.env.UPTIME_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.RENDER_DISK_PATH || '';
const VOL_FILE = VOL_DIR ? path.join(VOL_DIR, 'appstate.json') : '';
function hasSessionFile(f) {
  try {
    const a = JSON.parse(fs.readFileSync(f, 'utf8'));
    return Array.isArray(a) && ['c_user', 'xs'].every((k) => a.some((c) => c && c.key === k && c.value));
  } catch (_) { return false; }
}
function restoreFromVolume() {
  try {
    if (!VOL_FILE || !core) return;
    let okOwner = true;
    try { okOwner = fs.readFileSync(VOL_FILE + '.owner', 'utf8').trim() === OWNER(); } catch (_) {}
    if (okOwner && hasSessionFile(VOL_FILE) && !hasSessionFile(cfg.appstatePath)) {
      fs.copyFileSync(VOL_FILE, cfg.appstatePath);
      log('💾 Volume থেকে আগের কুকি ফিরিয়ে আনা হয়েছে — নতুন লগইন লাগবে না');
    }
  } catch (e) { log('Volume থেকে কুকি ফেরাতে পারিনি: ' + e.message, 'warn'); }
}
function mirrorToVolume() {
  try {
    if (!VOL_FILE || !core || !hasSessionFile(cfg.appstatePath)) return;
    const cur = fs.readFileSync(cfg.appstatePath, 'utf8');
    let old = '';
    try { old = fs.readFileSync(VOL_FILE, 'utf8'); } catch (_) {}
    if (cur !== old) { fs.mkdirSync(VOL_DIR, { recursive: true }); fs.writeFileSync(VOL_FILE, cur); fs.writeFileSync(VOL_FILE + '.owner', OWNER()); }
  } catch (_) {}
}

// ───────── কুকি Telegram-এও ব্যাকআপ (কোনো এক্সট্রা সেটআপ ছাড়াই) ─────────
// config.json-এর JUWEL_ALERT-এ TG_TOKEN ও TG_CHAT দেওয়া থাকলে কুকি ফাইলটা আপনার নিজের Telegram চ্যাটে পিন করা থাকে।
// রিস্টার্ট/রিডিপ্লয়ে সার্ভারের ফাইল মুছে গেলেও নতুন লগইন ছাড়াই কুকি ফিরে আসে (বারবার নতুন লগইন = ক্যাপচা)।
// বন্ধ করতে: config.json-এ "FB_COOKIE_TG_BACKUP": false  অথবা env FB_COOKIE_TG_BACKUP=0
const crypto = require('crypto');
let TG_TOKEN = process.env.JUWEL_TG_TOKEN || '';
let TG_CHAT = process.env.JUWEL_TG_CHAT || '';
let TG_BACKUP_ON = String(process.env.FB_COOKIE_TG_BACKUP || '0') === '1'; // ডিফল্ট বন্ধ — কুকি সংবেদনশীল, গ্রুপে গেলে সবাই নিতে পারে
let TG_ALERTS_ON = String(process.env.FB_TG_ALERTS || '0') === '1'; // গার্ডিয়ানের নোটিশ — ডিফল্টে বন্ধ, কোনো মেসেজ যায় না
try {
  const _c = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8'));
  const a = _c.JUWEL_ALERT || {};
  TG_TOKEN = TG_TOKEN || String(a.TG_TOKEN || '').trim();
  TG_CHAT = TG_CHAT || String(a.TG_CHAT || '').trim();
  if (_c.FB_COOKIE_TG_BACKUP === true) TG_BACKUP_ON = true;
  if (_c.FB_TG_ALERTS === true) TG_ALERTS_ON = true;
} catch (_) {}
const TG_API = (process.env.JUWEL_TG_API || 'https://api.telegram.org').replace(/\/+$/, '');
const TG_READY = () => !!(TG_TOKEN && TG_CHAT);
const OWNER = () => crypto.createHash('sha256').update(String(cfg.email || '').toLowerCase()).digest('hex').slice(0, 16);
const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
let tgBackupMsgId = 0;
let tgBackupHash = '';

async function tgCall(method, body, isForm) {
  const r = await fetch(`${TG_API}/bot${TG_TOKEN}/${method}`, {
    method: 'POST',
    headers: isForm ? undefined : { 'content-type': 'application/json' },
    body: isForm ? body : JSON.stringify(body || {}),
    signal: AbortSignal.timeout(10000)
  });
  const j = await r.json();
  if (!j.ok) throw new Error(j.description || 'telegram error');
  return j.result;
}

// ───────── Redis (Upstash) এ এনক্রিপ্ট করে কুকি ব্যাকআপ — ঐচ্ছিক ─────────
// হোস্টের Environment Variables-এ UPSTASH_REDIS_REST_URL ও UPSTASH_REDIS_REST_TOKEN থাকলেই চালু (আপটাইম-কিপারের মতোই)।
// কুকি AES-256 দিয়ে তালাবন্ধ থাকে (চাবি = আপনার FB_PASSWORD), তাই ডাটাবেসে কেউ ঢুকলেও কুকি পড়তে পারবে না।
const REDIS_URL = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || '';
const REDIS_READY = () => !!(REDIS_URL && REDIS_TOKEN && cfg.password);
let redisHash = '';
async function redisCmd(cmd) {
  const r = await fetch(REDIS_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + REDIS_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(8000)
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const RKEY = () => 'bot:appstate:' + OWNER();
const sealKey = () => crypto.createHash('sha256').update('jw|' + String(cfg.password) + '|' + OWNER()).digest();
function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', sealKey(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
function unseal(b64) {
  const b = Buffer.from(b64, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', sealKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
async function restoreFromRedis() {
  try {
    if (!core || !REDIS_READY() || hasSessionFile(cfg.appstatePath)) return;
    const v = await redisCmd(['GET', RKEY()]);
    if (!v) return;
    const text = unseal(v); // পাসওয়ার্ড বদলালে/অন্য আইডি হলে এখানেই ব্যর্থ হবে → ফেরাব না
    if (!validList(JSON.parse(text))) return;
    fs.writeFileSync(cfg.appstatePath, text);
    redisHash = sha(text);
    log('💾 সুরক্ষিত ব্যাকআপ থেকে আগের কুকি ফিরিয়ে আনা হয়েছে — নতুন লগইন লাগবে না');
  } catch (_) {}
}
async function backupToRedis() {
  try {
    if (!core || !REDIS_READY() || !hasSessionFile(cfg.appstatePath)) return;
    const text = fs.readFileSync(cfg.appstatePath, 'utf8');
    const h = sha(text);
    if (h === redisHash) return;
    await redisCmd(['SET', RKEY(), seal(text)]);
    redisHash = h;
  } catch (e) { log('সুরক্ষিত ব্যাকআপ হয়নি: ' + e.message, 'warn'); }
}

async function tgNotify(text) {
  try {
    if (!TG_READY() || !TG_ALERTS_ON) return;
    await tgCall('sendMessage', { chat_id: TG_CHAT, text: String(text).slice(0, 3500) });
  } catch (_) {}
}

function validList(arr) {
  return Array.isArray(arr) && ['c_user', 'xs'].every((k) => arr.some((c) => c && c.key === k && c.value));
}

let _tgPrivate = null;
async function tgIsPrivate() {
  if (_tgPrivate !== null) return _tgPrivate;
  try {
    const chat = await tgCall('getChat', { chat_id: TG_CHAT });
    _tgPrivate = !!chat && chat.type === 'private';
  } catch (_) { _tgPrivate = false; }
  if (!_tgPrivate) log('🔒 TG_CHAT প্রাইভেট চ্যাট নয় (গ্রুপ/চ্যানেল) — কুকি সেখানে পাঠাব না, ব্যাকআপ বন্ধ', 'warn');
  return _tgPrivate;
}

async function restoreFromTelegram() {
  try {
    if (!core || !TG_BACKUP_ON || !TG_READY() || hasSessionFile(cfg.appstatePath)) return;
    if (!(await tgIsPrivate())) return;
    const chat = await tgCall('getChat', { chat_id: TG_CHAT });
    const m = chat && chat.pinned_message;
    if (!m || !m.document) return;
    const cap = String(m.caption || '');
    const isOld = cap.startsWith('JWCK|');
    if (!isOld && m.document.file_name !== 'appstate.json') return;
    if (isOld && cap.slice(5, 21) !== OWNER()) return;
    const f = await tgCall('getFile', { file_id: m.document.file_id });
    const res = await fetch(`${TG_API}/file/bot${TG_TOKEN}/${f.file_path}`, { signal: AbortSignal.timeout(10000) });
    const raw = await res.text();
    let list;
    if (isOld) list = JSON.parse(raw);
    else {
      const o = JSON.parse(raw);
      if (!o || o.owner !== OWNER()) return; // অন্য আইডির কুকি — ফেরাব না
      list = o.appstate;
    }
    if (!validList(list)) return;
    const text = JSON.stringify(list, null, 2);
    fs.writeFileSync(cfg.appstatePath, text);
    tgBackupMsgId = m.message_id;
    tgBackupHash = sha(text);
    log('💾 Telegram থেকে আগের কুকি ফিরিয়ে আনা হয়েছে — নতুন লগইন লাগবে না');
  } catch (e) { log('Telegram থেকে কুকি ফেরাতে পারিনি: ' + e.message, 'warn'); }
}

async function backupToTelegram() {
  try {
    if (!core || !TG_BACKUP_ON || !TG_READY() || !hasSessionFile(cfg.appstatePath)) return;
    if (!(await tgIsPrivate())) return;
    const text = fs.readFileSync(cfg.appstatePath, 'utf8');
    const h = sha(text);
    if (h === tgBackupHash) return;
    const payload = JSON.stringify({ v: 1, owner: OWNER(), appstate: JSON.parse(text) });
    const form = new FormData();
    form.append('chat_id', TG_CHAT);
    form.append('disable_notification', 'true');
    form.append('document', new Blob([payload], { type: 'application/json' }), 'appstate.json');
    const sent = await tgCall('sendDocument', form, true);
    await tgCall('pinChatMessage', { chat_id: TG_CHAT, message_id: sent.message_id, disable_notification: true }).catch(() => {});
    // "পিন করা হয়েছে" সার্ভিস-মেসেজটা চ্যাটে যেন না থাকে (সাধারণত পরের মেসেজ আইডি)
    await tgCall('deleteMessage', { chat_id: TG_CHAT, message_id: sent.message_id + 1 }).catch(() => {});
    if (tgBackupMsgId) {
      await tgCall('deleteMessage', { chat_id: TG_CHAT, message_id: tgBackupMsgId }).catch(() => {}); // পুরনো কপি মুছে দিই
      await tgCall('deleteMessage', { chat_id: TG_CHAT, message_id: tgBackupMsgId + 1 }).catch(() => {});
    }
    tgBackupMsgId = sent.message_id;
    tgBackupHash = h;
  } catch (e) { log('Telegram-এ কুকি ব্যাকআপ হয়নি: ' + e.message, 'warn'); }
}

// ইমেইল+পাসওয়ার্ড না থাকলে বা AUTO_LOGIN.ENABLED=false হলে গার্ডিয়ান পুরো বন্ধ; বট আগের মতোই চলবে
const DISABLED = !CREDIT_OK || !cfg.enabled || !cfg.email || !cfg.password;
const RESTART_AFTER_MS = 180000; // কুকি লেখার পর এত সময়ে বট লগইন না করলে রিস্টার্ট
const SYNC_DEBOUNCE_MS = 120000;

let bot = null;
let shuttingDown = false;
let deliberateRestart = false;
let deadHits = [];
let lastBotOkAt = 0;
let lastWriteAt = 0;
let lastReactiveSync = 0;
let lastRestartAt = 0;
let stopLoop = null;

cfg.onWrite = () => {
  lastWriteAt = Date.now();
  const t = setTimeout(() => {
    if (lastBotOkAt < lastWriteAt && Date.now() - lastRestartAt > 600000) {
      log('নতুন কুকির পরও বট লগইন করেনি — বট রিস্টার্ট করছি', 'warn');
      lastRestartAt = Date.now();
      restartBot();
    }
  }, RESTART_AFTER_MS);
  if (t.unref) t.unref();
};

// অটো-লগইন ব্যর্থ হলে Telegram-এ জানাই (যাতে আপনি জানেন বট কেন বন্ধ)
function reportResult(res) {
  if (!res) return;
  if (res.state === 'login_failed') {
    tgNotify('⚠️ বট: অটো-লগইন ব্যর্থ হয়েছে\nকারণ: ' + res.reason + (res.hint ? '\n👉 ' + res.hint : ''));
  } else if (res.state === 'needs_human') {
    tgNotify('⚠️ বট: ফেসবুক ভেরিফিকেশন (' + (res.reason || 'checkpoint/captcha') + ') চাইছে\n👉 ফোনের ফেসবুক অ্যাপে "এটা আমি" দিয়ে ভেরিফাই করুন, তারপর রিডিপ্লয় দিন');
  } else if (res.state === 'error') {
    tgNotify('⚠️ বট: ব্রাউজার/গার্ডিয়ান ত্রুটি\n' + String(res.reason || '').split('\n')[0].slice(0, 300));
  } else if (res.state === 'ok' && res.wrote) {
    tgNotify('✅ বট: নতুন কুকি নেওয়া হয়েছে');
  }
}

function scan(line) {
  const text = line.replace(ANSI_RE, '');
  if (OK_RE.test(text)) lastBotOkAt = Date.now();
  if (DEAD_RE.test(text) && !DISABLED) {
    // গ্রুপের কেউ চ্যাটে এমন লেখা লিখলে (যা লগে ছাপা হয়) ভুল ট্রিগার না হয় — তাই ৯০ সেকেন্ডে অন্তত ২টা সংকেত লাগবে
    const now = Date.now();
    deadHits = deadHits.filter((t) => now - t < 90000);
    deadHits.push(now);
    if (deadHits.length >= 2 && now - lastReactiveSync > SYNC_DEBOUNCE_MS) {
      lastReactiveSync = now;
      deadHits = [];
      log('বটের লগে সেশন-মৃত সংকেত ধরা পড়েছে — কুকি রিফ্রেশ করছি', 'warn');
      core
        .syncOnce(cfg, { force: true, reason: 'bot-reported-session-dead' })
        .then((res) => reportResult(res))
        .catch((e) => log(e.message, 'error'));
    }
  }
}

function pipeLines(stream, sink) {
  let buf = '';
  stream.on('data', (chunk) => {
    sink.write(chunk);
    buf += chunk.toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      scan(buf.slice(0, i));
      buf = buf.slice(i + 1);
    }
    if (buf.length > 20000) buf = buf.slice(-2000);
  });
}

function startBot() {
  bot = spawn(process.execPath, [path.join(ROOT, 'Juwel.js')], {
    cwd: ROOT,
    stdio: ['inherit', 'pipe', 'pipe'],
    env: { ...process.env, JUWEL_GUARDED: '1', ...(process.stdout.isTTY ? { FORCE_COLOR: '1' } : {}) }
  });
  pipeLines(bot.stdout, process.stdout);
  pipeLines(bot.stderr, process.stderr);

  bot.on('close', (code, signal) => {
    bot = null;
    if (shuttingDown) return process.exit(0);
    if (deliberateRestart) {
      deliberateRestart = false;
      return setTimeout(startBot, 2000);
    }
    if (code === 0 && !signal) {
      log('বট স্বাভাবিকভাবে বন্ধ হয়েছে');
      return process.exit(0);
    }
    log(`বট বন্ধ (code=${code} signal=${signal || '-'}), ৫ সেকেন্ডে আবার চালু`, 'warn');
    setTimeout(startBot, 5000);
  });
}

function restartBot() {
  if (!bot) return;
  deliberateRestart = true;
  bot.kill('SIGTERM');
  setTimeout(() => bot && bot.kill('SIGKILL'), 8000).unref();
}

function shutdown(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  mirrorToVolume();
  backupToRedis();
  backupToTelegram();
  if (stopLoop) stopLoop();
  if (bot) {
    bot.kill(sig);
    bot.once('close', () => process.exit(0));          // বট নিজে বন্ধ হলেই আমরাও বন্ধ
    setTimeout(() => process.exit(0), 12000).unref();  // সর্বোচ্চ ১২ সেকেন্ড (বন্ধের নোটিশ পাঠানোর সময় দিতে)
  } else {
    process.exit(0);
  }
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

(async () => {
  if (DISABLED) {
    if (!core) { /* উপরে জানানো হয়েছে */ } else if (!CREDIT_OK) log('ক্রেডিট পরিবর্তন করা হয়েছে — অটো-কুকি বন্ধ, বট সাধারণভাবে চালু হচ্ছে', 'error');
    else log('অটো-লগইন বন্ধ (config.json-এ FB_EMAIL/FB_PASSWORD দিলে চালু হবে) — বট সাধারণভাবে চালু হচ্ছে');
  } else {
    restoreFromVolume();
    await restoreFromRedis();
    await restoreFromTelegram();
    log('অটো-লগইন চালু — লগআউট হলে ' + cfg.email.replace(/^(.{2}).*(@.*)?$/, (m, a, b) => a + '***' + (b || '')) + ' দিয়ে নিজে লগইন করে কুকি নেবে');
    try {
      // শুধু appstate.json নেই/নষ্ট থাকলেই চালুর আগে ব্রাউজার খুলি (নইলে বট সরাসরি চালু, RAM বাঁচে)
      if (!core.needsLogin(cfg)) {
        log('✅ appstate.json-এর কুকি দিয়ে বট চলবে — লগআউট হলে অটো-লগইন করে নিজে নতুন কুকি নেবে');
      }
      if (core.needsLogin(cfg)) {
        log('appstate.json-এ কুকি নেই — ইমেইল/পাসওয়ার্ড দিয়ে লগইন করে কুকি নিচ্ছি...');
        const res = await Promise.race([
          core.syncOnce(cfg, { reason: 'startup' }).then((r) => { reportResult(r); return r; }),
          new Promise((r) => setTimeout(() => r({ state: 'timeout' }), 180000))
        ]);
        log(`চালুর আগের কুকি চেক: ${res.state}${res.reason ? ' (' + res.reason + ')' : ''}`);
      }
      if (cfg.intervalMs > 0) stopLoop = core.runForever(cfg, { skipFirst: true });
    } catch (e) {
      log('গার্ডিয়ান বন্ধ রেখে বট চালু হচ্ছে: ' + e.message, 'warn');
    }
  }
  mirrorToVolume();
  backupToRedis();
  backupToTelegram();
  setInterval(() => { mirrorToVolume(); backupToRedis(); backupToTelegram(); }, 60000).unref();
  startBot();
})();

module.exports = { started: true };
