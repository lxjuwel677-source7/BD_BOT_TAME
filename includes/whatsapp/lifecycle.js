// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/lifecycle.js — বট অফ হলে হোস্টের রানও অফ করে দেয়
//
// সমস্যা: বট বন্ধ/লগআউট হলে বা রিডিপ্লয় দিলে পুরনো রান বেঁচে থাকে। নতুন রানে কোড বসালে
//         পুরনো আর নতুন দুই ইনস্ট্যান্স একই সেশন নিয়ে টানাটানি করে → "already linked" / লগআউট।
//
// সমাধান (এই ফাইল):
//   stopRun(reason, hooks)
//     1) WhatsApp সকেট বন্ধ (সেশন ফাইল মোছে না, লগআউটও করে না)
//     2) হোস্টকে বলে সার্ভিস বন্ধ করতে:
//          • Render  → API suspend   (দরকার: env RENDER_API_KEY; RENDER_SERVICE_ID Render নিজেই দেয়)
//          • Railway → API deploymentStop (দরকার: env RAILWAY_API_TOKEN অথবা RAILWAY_PROJECT_TOKEN)
//     3) API না থাকলে/ব্যর্থ হলে:
//          • Railway/অন্য → process.exit(0)  (railway.json-এ ON_FAILURE, তাই আর রিস্টার্ট হয় না)
//          • Render      → "standby": প্রসেস জেগে থাকে কিন্তু WhatsApp-এ আর ঢোকে না, সেলফ-পিংও বন্ধ
//                          (Render exit করলে নিজে নিজে আবার চালু করে দেয়, তাই exit করা হয় না)
//
// সেটিং: bot-number.json (ডিফল্ট বসানো আছে) অথবা ENV (ENV আগে পড়া হয়)
// ENV (সব ঐচ্ছিক):
//   WA_OFFLINE_SHUTDOWN_MIN  ডিফল্ট 0   — 0 = অফলাইন হলেও রান বন্ধ হবে না, নিজে নিজে রিকানেক্ট করে
//                                         দিনের পর দিন চলবে (আগে ৫ মিনিটে বন্ধ হয়ে যেত, সেটাই ছিল
//                                         বট বেশিদিন না চলার একটা বড় কারণ)
//   WA_PAIR_WAIT_SHUTDOWN_MIN ডিফল্ট 60 — কখনো লিংক না হওয়া রান এত মিনিট পর বন্ধ (0 = বন্ধ রাখা)
//   WA_REPLACED_ACTION       ডিফল্ট stop — 440 (অন্য ইনস্ট্যান্স সেশন নিয়েছে) এলে নিজে বন্ধ; "retry" দিলে পুরনো নিয়ম
//   WA_REPLACED_SHUTDOWN_SEC ডিফল্ট 30   — 440 পাওয়ার কত সেকেন্ড পর বন্ধ হবে
// ══════════════════════════════════════════════
"use strict";

const https = require("https");
const fs = require("fs");
const path = require("path");
const logger = require("../../utils/log");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v, d) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);

// সেটিং আগে ENV থেকে, না থাকলে bot-number.json থেকে, না থাকলে ডিফল্ট — তাই আলাদা কিছু যোগ করা লাগে না
function fileCfg() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "bot-number.json"), "utf8")) || {}; } catch (_) { return {}; }
}
const pick = (envName, fileName) => {
  const e = process.env[envName];
  if (e !== undefined && String(e).trim() !== "") return String(e).trim();
  const v = fileCfg()[fileName];
  return v === undefined || v === null ? "" : String(v).trim();
};
const cfg = () => ({
  offlineMin: num(pick("WA_OFFLINE_SHUTDOWN_MIN", "OFFLINE_SHUTDOWN_MIN"), 0),
  pairWaitMin: num(pick("WA_PAIR_WAIT_SHUTDOWN_MIN", "PAIR_WAIT_SHUTDOWN_MIN"), 60),
  replacedAction: pick("WA_REPLACED_ACTION", "REPLACED_ACTION").toLowerCase() === "retry" ? "retry" : "stop",
  replacedSec: num(pick("WA_REPLACED_SHUTDOWN_SEC", "REPLACED_SHUTDOWN_SEC"), 30)
});

const host = () => ({
  render: !!(process.env.RENDER || process.env.RENDER_SERVICE_ID),
  railway: !!(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_DEPLOYMENT_ID)
});

const PAIR_STATE_FILE = path.join(__dirname, "..", "..", ".pair-state.json");
function writeState(o) {
  try { fs.writeFileSync(PAIR_STATE_FILE, JSON.stringify({ ...o, updatedAt: Date.now() })); } catch (_) {}
}

function request(options, body, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => resolve({ status: res.statusCode, body: data }));
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

// ── Render: POST /v1/services/{id}/suspend ──
async function suspendRender() {
  const key = pick("RENDER_API_KEY", "RENDER_API_KEY");
  const id = (process.env.RENDER_SERVICE_ID || "").trim();
  if (!key) return { ok: false, reason: "RENDER_API_KEY সেট করা নেই" };
  if (!id) return { ok: false, reason: "RENDER_SERVICE_ID পাওয়া যায়নি" };
  const r = await request({
    method: "POST",
    hostname: "api.render.com",
    path: `/v1/services/${encodeURIComponent(id)}/suspend`,
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }
  });
  if (r.status >= 200 && r.status < 300) return { ok: true, how: "Render suspend" };
  return { ok: false, reason: `Render API ${r.status}: ${String(r.body).slice(0, 200)}` };
}

// ── Railway: GraphQL deploymentStop(id) ──
async function stopRailway() {
  const account = pick("RAILWAY_API_TOKEN", "RAILWAY_API_TOKEN");
  const project = pick("RAILWAY_PROJECT_TOKEN", "RAILWAY_PROJECT_TOKEN");
  const dep = (process.env.RAILWAY_DEPLOYMENT_ID || "").trim();
  if (!account && !project) return { ok: false, reason: "RAILWAY_API_TOKEN / RAILWAY_PROJECT_TOKEN সেট করা নেই" };
  if (!dep) return { ok: false, reason: "RAILWAY_DEPLOYMENT_ID পাওয়া যায়নি" };
  const payload = JSON.stringify({
    query: "mutation($id: String!){ deploymentStop(id: $id) }",
    variables: { id: dep }
  });
  const headers = { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) };
  if (project) headers["Project-Access-Token"] = project; else headers.Authorization = `Bearer ${account}`;
  const r = await request({ method: "POST", hostname: "backboard.railway.com", path: "/graphql/v2", headers }, payload);
  let j = null;
  try { j = JSON.parse(r.body); } catch (_) {}
  if (r.status >= 200 && r.status < 300 && j && !j.errors) return { ok: true, how: "Railway deploymentStop" };
  const msg = j && j.errors && j.errors[0] && j.errors[0].message;
  return { ok: false, reason: `Railway API ${r.status}${msg ? ": " + msg : ""}` };
}

async function stopPlatform() {
  const h = host();
  try {
    if (h.render) return await suspendRender();
    if (h.railway) return await stopRailway();
  } catch (e) {
    return { ok: false, reason: "API ত্রুটি: " + (e && e.message) };
  }
  return { ok: false, reason: "Render/Railway চেনা যায়নি" };
}

let stopping = false;
let standby = false;

/**
 * @param {string} reason  কেন বন্ধ হচ্ছে (লগে দেখাবে)
 * @param {{closeSocket?: Function, number?: string}} hooks
 */
async function stopRun(reason, hooks = {}) {
  if (stopping) return;
  stopping = true;
  global.__waStopped = true;

  console.log("\n\x1b[41m\x1b[97m\x1b[1m  ⛔ BOT RUN STOPPING  \x1b[0m " + reason + "\n");
  logger("[STOP] " + reason, "warn");
  writeState({ status: "stopped", number: hooks.number || "", reason });
  try { if (hooks.closeSocket) await hooks.closeSocket(); } catch (_) {}

  const r = await stopPlatform();
  if (r.ok) {
    logger(`[STOP] ${r.how} সফল — হোস্ট কিছুক্ষণের মধ্যেই এই রান বন্ধ করে দেবে।`, "warn");
    await sleep(120000); // হোস্ট SIGTERM পাঠালে প্রসেস নিজেই বন্ধ হবে
  } else {
    logger("[STOP] হোস্ট API দিয়ে বন্ধ করা যায়নি (" + r.reason + ")", "warn");
  }

  if (host().render) {
    // Render প্রসেস exit করলে নিজে আবার চালু করে → পুরনো/নতুন পাল্লা শুরু হবে। তাই exit নয়, স্ট্যান্ডবাই।
    standby = true;
    logger("[STANDBY] Render-এ বট এখন নিষ্ক্রিয় (WhatsApp-এ ঢুকছে না)। পুরোপুরি অফ করতে Render ড্যাশবোর্ড থেকে Suspend দিন, অথবা RENDER_API_KEY সেট করলে পরেরবার নিজেই অফ হবে।", "warn");
    return;
  }
  await sleep(1000);
  process.exit(0);
}

module.exports = { pick, stopRun, config: cfg, isStopping: () => stopping, isStandby: () => standby, _stopPlatform: stopPlatform };
