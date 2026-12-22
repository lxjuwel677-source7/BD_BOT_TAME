// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/api.js
//
// মিরাই কমান্ডগুলো যে `api` ব্যবহার করে (api.sendMessage, api.getThreadInfo,
// api.unsendMessage, api.setMessageReaction, api.removeUserFromGroup ...) —
// সেই একই ইন্টারফেস, কিন্তু ভেতরে হোয়াটসঅ্যাপ (Baileys) দিয়ে চলে।
// ══════════════════════════════════════════════
"use strict";

const S = require("./state");
const media = require("./media");
const server = require("./localServer");
const { createMapper, unwrap, bodyOf, attachmentsOf } = require("./events");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, label) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error((label || "operation") + " timeout")), ms))]);

/** callback(err, data) এবং Promise — দুই স্টাইলই সাপোর্ট */
function run(factory, cb) {
  const p = (async () => factory())();
  p.catch(() => {}); // fire-and-forget কলে unhandledRejection এড়াতে
  if (typeof cb === "function") {
    p.then(
      (r) => { try { cb(null, r); } catch (e) { console.log("[WA-API] callback error:", e && e.message); } },
      (e) => { try { cb(e); } catch (x) { console.log("[WA-API] callback error:", x && x.message); } }
    );
    return p.catch(() => undefined);
  }
  return p;
}

const UNSUPPORTED = [
  "changeNickname", "changeThreadColor", "changeThreadEmoji", "createAITheme", "setThreadThemeMqtt",
  "changeThreadTheme", "unfriend", "setPostReaction", "createPoll", "createPost", "forwardAttachment",
  "getThemePictures", "muteThread", "changeArchivedStatus", "handleMessageRequest", "searchForThread",
  "getThreadHistory", "getThreadPictures", "resolvePhotoUrl", "getUserID", "getUID", "getthreadID",
  "getThreadID", "shareLink", "shareContact", "addExternalModule", "refreshFb_dtsg", "deleteMessage"
];

function unsupportedFn(name) {
  return function (...args) {
    const cb = args.find((a) => typeof a === "function");
    const err = new Error(`'${name}' হোয়াটসঅ্যাপে সমর্থিত নয় (Facebook-only feature)`);
    err.unsupported = true;
    if (cb) {
      try { cb(err); } catch (_) {}
      return Promise.resolve(undefined);
    }
    const p = Promise.reject(err);
    p.catch(() => {});
    return p;
  };
}

function applyMentions(body, mentions) {
  const jids = [];
  if (!Array.isArray(mentions) || mentions.length === 0) return { text: body, mentionJids: jids };
  let text = body;
  let cursor = 0;
  for (const m of mentions) {
    if (!m || m.id == null) continue;
    const jid = S.jidFromId(m.id);
    jids.push(jid);
    const user = S.splitJid(jid).user;
    const tag = String(m.tag == null ? "" : m.tag);
    if (!tag) continue;
    let at = text.indexOf(tag, Math.min(cursor, text.length));
    if (at < 0) at = text.indexOf(tag);
    if (at >= 0) {
      const repl = "@" + user;
      text = text.slice(0, at) + repl + text.slice(at + tag.length);
      cursor = at + repl.length;
    }
  }
  return { text, mentionJids: [...new Set(jids)] };
}

/**
 * @param rt { getSock, isReady, waitReady(ms), config(), doLogout() }
 * @returns {{api, mapper, emit}}
 */
function createApi(rt) {
  const cfg = rt.config();
  const groupCache = new Map(); // jid → { at, meta, raw: Map(id→jid), admins, ids }
  const GROUP_TTL = 60 * 1000;
  let allGroupsCache = { at: 0, list: [] };

  const invalidateGroup = (jid) => { groupCache.delete(String(jid)); allGroupsCache.at = 0; };

  const mapper = createMapper({
    mediaUrl: server.mediaUrl,
    maxAgeSec: cfg.maxAgeSec,
    invalidateGroup
  });

  const botId = () => {
    const sock = rt.getSock();
    const fromSock = sock && sock.user && sock.user.id ? S.idFromJid(sock.user.id) : "";
    return fromSock || cfg.botNumber || "";
  };

  /* ───────── বাইরে যাওয়া মেসেজ কিউ (WhatsApp-এর স্প্যাম ফিল্টার এড়াতে ছোট ব্যবধান) ───────── */
  // ব্যান ঠেকাতে: মেসেজের মাঝে র‍্যান্ডম বিরতি + প্রতি মিনিটে সর্বোচ্চ সংখ্যা (বেশি হলে অপেক্ষা, বাদ যায় না)
  let queue = Promise.resolve();
  let lastSendAt = 0;
  const sentTimes = [];
  function enqueue(job) {
    const task = queue.then(async () => {
      const c = rt.config();
      const wait = lastSendAt + c.sendGapMs + Math.floor(Math.random() * 900) - Date.now();
      if (wait > 0) await sleep(wait);
      const cap = c.maxPerMinute || 25;
      for (;;) {
        const now = Date.now();
        while (sentTimes.length && now - sentTimes[0] > 60000) sentTimes.shift();
        if (sentTimes.length < cap) break;
        await sleep(Math.max(500, 60000 - (now - sentTimes[0])));
      }
      sentTimes.push(Date.now());
      try {
        return await withTimeout(job(), 90000, "send");
      } finally {
        lastSendAt = Date.now();
      }
    });
    queue = task.catch(() => {});
    return task;
  }

  const sock = () => {
    const s = rt.getSock();
    if (!s) throw new Error("WhatsApp এখনো সংযুক্ত হয়নি");
    return s;
  };

  function record(res, jid, threadID) {
    if (res && res.key) {
      S.putMsg({ key: res.key, message: res.message, jid, threadID: String(threadID), senderID: botId() });
    }
    return res;
  }

  const infoOf = (res, threadID) => ({
    messageID: res && res.key ? res.key.id : undefined,
    threadID: String(threadID),
    timestamp: Date.now(),
    type: "message"
  });

  /* ───────── sendMessage ───────── */
  async function doSend(msg, threadID, replyTo) {
    await rt.waitReady(60000);
    const s = sock();
    const id = String(threadID);
    const jid = S.jidFromId(id);

    // অচেনা নাম্বারে মেসেজ পাঠানো আটকানো (ব্যান ঝুঁকি): যার কাছ থেকে কখনো মেসেজ/গ্রুপ-সম্পর্ক পাইনি তাকে নয়
    if (!S.isGroupJid(jid) && !S.maps.idToJid.has(id) && !(rt.config().admins || []).concat(global.config.ADMINBOT || []).map(String).includes(id)) {
      throw new Error("অচেনা নাম্বারে মেসেজ পাঠানো বন্ধ (সুরক্ষা): " + id);
    }

    let body = msg.body != null ? String(msg.body) : "";
    if (!body && msg.emoji) body = String(msg.emoji);
    if (msg.url) body = (body ? body + "\n" : "") + msg.url;
    const { text, mentionJids } = applyMentions(body, msg.mentions);

    const opts = {};
    if (replyTo) {
      const q = S.getMsg(replyTo);
      if (q) opts.quoted = { key: q.key, message: q.message };
    }

    let atts = msg.attachment == null ? [] : Array.isArray(msg.attachment) ? msg.attachment : [msg.attachment];
    atts = atts.filter((a) => a != null);

    const sent = [];

    // মানুষের মতো "typing..." দেখানো (ছোট)
    try {
      await s.sendPresenceUpdate("composing", jid);
      await sleep(Math.min(2500, 400 + body.length * 20) + Math.floor(Math.random() * 400));
      await s.sendPresenceUpdate("paused", jid);
    } catch (_) {}

    if (msg.location && msg.location.latitude != null) {
      sent.push(record(await s.sendMessage(jid, {
        location: { degreesLatitude: Number(msg.location.latitude), degreesLongitude: Number(msg.location.longitude) }
      }, opts), jid, id));
    }

    // লেখা প্রথম ছবি/ভিডিও/ফাইলের ক্যাপশন হয়ে যায় (অডিওর ক্যাপশন হয় না, তাই সেটা আলাদা যায়)
    let textPending = text;
    for (const a of atts) {
      let att;
      try {
        att = await media.resolveAttachment(a);
      } catch (e) {
        console.log("[WA-API] attachment skipped:", e && e.message);
        continue;
      }
      const isAudio = att.mime.startsWith("audio/");
      const caption = !isAudio && textPending ? textPending : "";
      const { content } = media.toContent(att, caption);
      if (caption && mentionJids.length) content.mentions = mentionJids;
      sent.push(record(await s.sendMessage(jid, content, opts), jid, id));
      if (caption) textPending = "";
    }

    if (textPending) {
      sent.push(record(await s.sendMessage(jid, { text: textPending, mentions: mentionJids }, opts), jid, id));
    }
    if (sent.length === 0) {
      throw new Error(atts.length ? "attachment পাঠানো যায়নি" : "পাঠানোর মতো কিছু নেই");
    }
    return infoOf(sent[0], id);
  }

  function sendMessage(msg, threadID, callback, replyTo) {
    if (typeof callback === "string" || typeof callback === "number") { replyTo = String(callback); callback = undefined; }
    if (typeof threadID === "function") { callback = threadID; threadID = undefined; }
    if (typeof msg === "string" || typeof msg === "number") msg = { body: String(msg) };
    msg = msg || {};
    return run(async () => {
      if (threadID == null || threadID === "") throw new Error("threadID নেই");
      const targets = Array.isArray(threadID) ? threadID : [threadID];
      let info;
      for (const t of targets) {
        const r = await enqueue(() => doSend(msg, t, replyTo));
        if (!info) info = r;
      }
      return info;
    }, callback);
  }

  /* ───────── মেসেজ অ্যাকশন ───────── */
  function entryOrThrow(messageID) {
    const e = S.getMsg(messageID);
    if (!e) throw new Error("মেসেজটি ক্যাশে নেই (messageID: " + messageID + ")");
    return e;
  }

  const unsendMessage = (messageID, cb) => run(async () => {
    await rt.waitReady(30000);
    const e = entryOrThrow(messageID);
    await enqueue(() => sock().sendMessage(e.jid, { delete: e.key }));
  }, cb);

  const editMessage = (text, messageID, cb) => run(async () => {
    await rt.waitReady(30000);
    const e = entryOrThrow(messageID);
    await enqueue(() => sock().sendMessage(e.jid, { text: String(text), edit: e.key }));
  }, cb);

  const setMessageReaction = (reaction, messageID, cb) => run(async () => {
    await rt.waitReady(30000);
    const e = entryOrThrow(messageID);
    await sock().sendMessage(e.jid, { react: { text: reaction == null ? "" : String(reaction), key: e.key } });
  }, typeof cb === "function" ? cb : undefined);

  const getMessage = (threadID, messageID, cb) => run(async () => {
    const e = entryOrThrow(messageID);
    const inner = unwrap(e.message);
    return {
      messageID: String(messageID),
      threadID: String(threadID || e.threadID),
      senderID: String(e.senderID || (e.key.fromMe ? botId() : S.idFromJid(e.key.participant || e.jid))),
      body: bodyOf(inner),
      attachments: attachmentsOf(inner, String(messageID), server.mediaUrl),
      timestamp: String(Date.now())
    };
  }, cb);

  /* ───────── ইউজার / গ্রুপ তথ্য ───────── */
  function userObj(id) {
    const name = id === botId() && rt.getSock() && rt.getSock().user && rt.getSock().user.name
      ? rt.getSock().user.name
      : S.displayName(id);
    const isPn = /^\d{8,13}$/.test(id);
    return {
      id,
      name,
      firstName: String(name).split(" ")[0],
      vanity: id,
      thumbSrc: server.avatarUrl(id),
      profileUrl: isPn ? "https://wa.me/" + id : "",
      type: "user",
      isFriend: false,
      isBirthday: false
    };
  }

  async function groupMeta(jid, force) {
    const hit = groupCache.get(jid);
    if (!force && hit && Date.now() - hit.at < GROUP_TTL) return hit;
    await rt.waitReady(30000);
    const meta = await withTimeout(sock().groupMetadata(jid), 30000, "groupMetadata");
    const raw = new Map();
    const ids = [];
    const admins = [];
    for (const p of meta.participants || []) {
      const pid = typeof p === "string" ? p : p.id || p.jid;
      if (!pid) continue;
      if (typeof p === "object") {
        S.learnMapping(p.lid || pid, p.phoneNumber || p.pn || p.jid);
        S.learnMapping(pid, p.phoneNumber || p.pn);
      }
      await S.ensureResolved(pid);
      S.rememberJid(pid);
      const id = S.idFromJid(pid);
      raw.set(id, pid);
      ids.push(id);
      if (typeof p === "object") {
        if (p.admin === "admin" || p.admin === "superadmin" || p.isAdmin || p.isSuperAdmin) admins.push(id);
        const nm = p.name || p.notify;
        if (nm) S.setName(id, nm);
      }
    }
    S.rememberJid(jid);
    mapper.noteSubject(S.idFromJid(jid), meta.subject);
    const entry = { at: Date.now(), meta, raw, ids, admins };
    groupCache.set(jid, entry);
    return entry;
  }

  async function threadInfoOf(threadID) {
    const id = String(threadID);
    const jid = S.jidFromId(id);
    if (S.isGroupJid(jid)) {
      const g = await groupMeta(jid);
      const m = g.meta;
      const owner = m.ownerPn || m.owner || "";
      return {
        threadID: id,
        threadName: m.subject || "",
        name: m.subject || "",
        participantIDs: g.ids.slice(),
        userInfo: g.ids.map(userObj),
        nicknames: {},
        adminIDs: g.admins.map((x) => ({ id: x })),
        isGroup: true,
        emoji: null,
        color: null,
        threadColor: null,
        imageSrc: server.avatarUrl(id, true),
        approvalMode: !!m.joinApprovalMode,
        messageCount: 0,
        unreadCount: 0,
        isSubscribed: true,
        ownerID: owner ? S.idFromJid(owner) : "",
        description: m.desc || "",
        creation: m.creation || 0
      };
    }
    const bot = botId();
    const ids = [...new Set([id, bot].filter(Boolean))];
    return {
      threadID: id,
      threadName: S.displayName(id),
      name: S.displayName(id),
      participantIDs: ids,
      userInfo: ids.map(userObj),
      nicknames: {},
      adminIDs: [],
      isGroup: false,
      emoji: null,
      color: null,
      imageSrc: server.avatarUrl(id),
      messageCount: 0
    };
  }

  const getThreadInfo = (threadID, cb) => run(() => threadInfoOf(threadID), cb);

  const getUserInfo = (ids, cb) => run(async () => {
    const list = Array.isArray(ids) ? ids : [ids];
    const out = {};
    for (const raw of list) {
      const id = String(raw);
      out[id] = userObj(id);
    }
    return out;
  }, cb);

  const getThreadList = (limit, timestamp, tags, cb) => {
    if (typeof limit === "function") { cb = limit; limit = 100; }
    if (typeof tags === "function") { cb = tags; tags = []; }
    return run(async () => {
      if (Date.now() - allGroupsCache.at > GROUP_TTL) {
        await rt.waitReady(30000);
        const all = await withTimeout(sock().groupFetchAllParticipating(), 45000, "groupFetchAllParticipating");
        const list = [];
        for (const [jid, meta] of Object.entries(all || {})) {
          S.rememberJid(jid);
          const tid = S.idFromJid(jid);
          mapper.noteSubject(tid, meta.subject);
          const ids = [];
          const admins = [];
          for (const p of meta.participants || []) {
            const pid = typeof p === "string" ? p : p.id || p.jid;
            if (!pid) continue;
            if (typeof p === "object") S.learnMapping(p.lid || pid, p.phoneNumber || p.pn || p.jid);
            S.rememberJid(pid);
            const pidn = S.idFromJid(pid);
            ids.push(pidn);
            if (typeof p === "object" && (p.admin === "admin" || p.admin === "superadmin")) admins.push(pidn);
          }
          list.push({
            threadID: tid,
            name: meta.subject || "",
            threadName: meta.subject || "",
            isGroup: true,
            participants: ids.map((u) => ({ userID: u })),
            participantIDs: ids,
            adminIDs: admins.map((x) => ({ id: x })),
            imageSrc: server.avatarUrl(tid, true),
            unreadCount: 0,
            messageCount: 0,
            snippet: "",
            folder: "INBOX",
            timestamp: String(Date.now()),
            emoji: null,
            color: null
          });
        }
        allGroupsCache = { at: Date.now(), list };
      }
      const n = Number(limit) > 0 ? Number(limit) : allGroupsCache.list.length;
      return allGroupsCache.list.slice(0, n);
    }, cb);
  };

  /* ───────── গ্রুপ ম্যানেজমেন্ট ───────── */
  async function participantJid(threadID, userID) {
    const id = String(userID);
    try {
      const g = await groupMeta(S.jidFromId(threadID));
      if (g.raw.has(id)) return g.raw.get(id);
    } catch (_) {}
    return S.jidFromId(id);
  }

  async function participantsUpdate(threadID, userIDs, action) {
    await rt.waitReady(30000);
    const gjid = S.jidFromId(threadID);
    const list = Array.isArray(userIDs) ? userIDs : [userIDs];
    const jids = [];
    for (const u of list) jids.push(await participantJid(threadID, u));
    const res = await enqueue(() => sock().groupParticipantsUpdate(gjid, jids, action));
    invalidateGroup(gjid);
    const bad = (Array.isArray(res) ? res : []).filter((r) => r && String(r.status) !== "200");
    if (bad.length) {
      const err = new Error(`${action} ব্যর্থ (status ${bad.map((b) => b.status).join(",")})`);
      err.statuses = bad;
      throw err;
    }
    return res;
  }

  const removeUserFromGroup = (userID, threadID, cb) => run(() => participantsUpdate(threadID, userID, "remove"), cb);
  const addUserToGroup = (userID, threadID, cb) => run(() => participantsUpdate(threadID, userID, "add"), cb);
  const changeAdminStatus = (threadID, adminIDs, adminStatus, cb) =>
    run(() => participantsUpdate(threadID, adminIDs, adminStatus ? "promote" : "demote"), cb);

  const setTitle = (title, threadID, cb) => run(async () => {
    await rt.waitReady(30000);
    const jid = S.jidFromId(threadID);
    mapper.noteSubject(S.idFromJid(jid), title); // নিজের বদলানো নামে ভুয়া ইভেন্ট এড়াতে
    await enqueue(() => sock().groupUpdateSubject(jid, String(title)));
    invalidateGroup(jid);
  }, cb);

  const changeGroupImage = (image, threadID, cb) => run(async () => {
    await rt.waitReady(30000);
    const att = await media.resolveAttachment(image);
    await enqueue(() => sock().updateProfilePicture(S.jidFromId(threadID), att.buffer));
    invalidateGroup(S.jidFromId(threadID));
  }, cb);

  const changeAvatar = (image, caption, expiration, cb) => run(async () => {
    await rt.waitReady(30000);
    const att = await media.resolveAttachment(image);
    const s = sock();
    await s.updateProfilePicture(s.user.id, att.buffer);
  }, [caption, expiration, cb].find((x) => typeof x === "function"));

  const changeBio = (bio, publish, cb) => run(async () => {
    await rt.waitReady(30000);
    await sock().updateProfileStatus(String(bio));
  }, [publish, cb].find((x) => typeof x === "function"));

  const changeBlockedStatus = (userID, block, cb) => run(async () => {
    await rt.waitReady(30000);
    await sock().updateBlockStatus(S.jidFromId(userID), block ? "block" : "unblock");
  }, cb);

  const createNewGroup = (participantIDs, title, cb) => {
    if (typeof title === "function") { cb = title; title = "New Group"; }
    return run(async () => {
      await rt.waitReady(30000);
      const jids = (participantIDs || []).map((u) => S.jidFromId(u));
      const meta = await enqueue(() => sock().groupCreate(String(title || "New Group"), jids));
      S.rememberJid(meta.id);
      invalidateGroup(meta.id);
      return S.idFromJid(meta.id);
    }, cb);
  };

  const deleteThread = (threadID, cb) => run(async () => {
    await rt.waitReady(30000);
    const jid = S.jidFromId(threadID);
    // গ্রুপ থেকে বের হওয়া; ইনবক্স হলে কিছু না করে সফল ধরা হয়
    if (S.isGroupJid(jid)) await sock().groupLeave(jid);
    invalidateGroup(jid);
  }, cb);

  /* ───────── টাইপিং / রিড ───────── */
  function sendTypingIndicator(threadID, cb) {
    let jid = "";
    try { jid = S.jidFromId(threadID); } catch (_) {}
    const s = rt.getSock();
    if (s && rt.isReady() && jid) s.sendPresenceUpdate("composing", jid).catch(() => {});
    if (typeof cb === "function") { try { cb(null); } catch (_) {} }
    return function end(cb2) {
      const s2 = rt.getSock();
      if (s2 && rt.isReady() && jid) s2.sendPresenceUpdate("paused", jid).catch(() => {});
      if (typeof cb2 === "function") { try { cb2(null); } catch (_) {} }
    };
  }
  const ok = (...args) => {
    const cb = args.find((a) => typeof a === "function");
    if (cb) { try { cb(null); } catch (_) {} }
    return Promise.resolve();
  };

  /* ───────── সাধারণ HTTP (কিছু কমান্ড api.httpGet/httpPost ব্যবহার করে) ───────── */
  const objArgs = (args) => args.filter((a) => a && typeof a === "object" && typeof a !== "function");
  const httpGet = (url, ...rest) => {
    const cb = rest.find((a) => typeof a === "function");
    const [form, headers] = objArgs(rest);
    return run(async () => {
      const r = await require("axios").get(url, { params: form, headers, responseType: "text", timeout: 30000, transformResponse: (x) => x });
      return r.data;
    }, cb);
  };
  const httpPost = (url, ...rest) => {
    const cb = rest.find((a) => typeof a === "function");
    const [form, headers] = objArgs(rest);
    return run(async () => {
      const body = new URLSearchParams();
      for (const [k, v] of Object.entries(form || {})) body.append(k, v);
      const r = await require("axios").post(url, body.toString(), {
        headers: Object.assign({ "Content-Type": "application/x-www-form-urlencoded" }, headers || {}),
        responseType: "text", timeout: 30000, transformResponse: (x) => x
      });
      return r.data;
    }, cb);
  };
  const httpPostFormData = (url, form, cb) => run(async () => {
    const FormData = require("form-data");
    const fd = new FormData();
    for (const [k, v] of Object.entries(form || {})) fd.append(k, v);
    const r = await require("axios").post(url, fd, { headers: fd.getHeaders(), responseType: "text", timeout: 30000, transformResponse: (x) => x });
    return r.data;
  }, cb);

  /* ───────── লিসেনার ───────── */
  let listener = null;
  const pending = [];
  function emit(event) {
    if (listener) {
      Promise.resolve()
        .then(() => listener(null, event))
        .catch((e) => console.log("[WA-API] listener error:", e && e.message));
    } else if (pending.length < 200) {
      pending.push(event);
    }
  }
  function listenMqtt(cb) {
    listener = cb;
    while (pending.length) emit(pending.shift());
    const handle = {
      stopListening() { listener = null; },
      stop() { listener = null; },
      end() { listener = null; },
      close() { listener = null; }
    };
    return handle;
  }

  const api = {
    // মূল
    sendMessage,
    sendMessageMqtt: sendMessage,
    unsendMessage,
    editMessage,
    setMessageReaction,
    getMessage,
    getThreadInfo,
    getUserInfo,
    getThreadList,
    getCurrentUserID: botId,
    // গ্রুপ
    removeUserFromGroup,
    addUserToGroup,
    changeAdminStatus,
    setTitle,
    changeGroupImage,
    createNewGroup,
    deleteThread,
    // প্রোফাইল
    changeAvatar,
    changeBio,
    changeBlockedStatus,
    getFriendsList: (cb) => run(async () => [], cb),
    // টাইপিং / রিড
    sendTypingIndicator,
    sendTyping: sendTypingIndicator,
    stopTyping: ok,
    markAsReadAll: ok,
    markAsRead: ok,
    markAsSeen: ok,
    markAsDelivered: ok,
    // HTTP
    httpGet,
    httpPost,
    httpPostFormData,
    // লাইফসাইকেল (Main.js / login.js যা চায়)
    listenMqtt,
    listen: listenMqtt,
    stopListening: () => { listener = null; },
    setOptions: () => {},
    setReconnectOptions: () => {},
    isAutoReLoginEnabled: () => false,
    enableAutoReLogin: () => {},
    getReconnectStatus: () => ({ connected: rt.isReady() }),
    getAppState: () => [],
    logout: (cb) => run(() => rt.doLogout(), cb),
    getEmojiUrl: (c, size) => `https://emojicdn.elk.sh/${encodeURIComponent(c)}`,
    // নিজস্ব হোয়াটসঅ্যাপ অ্যাক্সেস (নতুন কমান্ড লিখলে কাজে লাগবে)
    isWhatsApp: true,
    getSocket: () => rt.getSock()
  };

  for (const name of UNSUPPORTED) if (!api[name]) api[name] = unsupportedFn(name);

  return { api, mapper, emit, invalidateGroup };
}

module.exports = { createApi, applyMentions, unsupportedFn };
