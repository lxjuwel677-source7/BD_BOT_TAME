// ══════════════════════════════════════════════
// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// includes/whatsapp/events.js
//
// Baileys ইভেন্ট (messages.upsert, group-participants.update, groups.update ...) →
// মিরাই/FCA ইভেন্ট (message, message_reply, message_reaction, message_unsend, event)।
// এভাবে Script/commands ও Script/events-এর কোড কোনো পরিবর্তন ছাড়াই চলে।
// ══════════════════════════════════════════════
"use strict";

const S = require("./state");

const WRAPPERS = [
  "ephemeralMessage", "viewOnceMessage", "viewOnceMessageV2", "viewOnceMessageV2Extension",
  "documentWithCaptionMessage", "editedMessage"
];

function unwrap(message) {
  let m = message;
  for (let i = 0; i < 6 && m; i++) {
    let next = null;
    for (const w of WRAPPERS) {
      if (m[w] && m[w].message) { next = m[w].message; break; }
    }
    if (!next) break;
    m = next;
  }
  return m || {};
}

function bodyOf(m) {
  if (!m) return "";
  return (
    m.conversation ||
    (m.extendedTextMessage && m.extendedTextMessage.text) ||
    (m.imageMessage && m.imageMessage.caption) ||
    (m.videoMessage && m.videoMessage.caption) ||
    (m.documentMessage && m.documentMessage.caption) ||
    (m.buttonsResponseMessage && m.buttonsResponseMessage.selectedButtonId) ||
    (m.listResponseMessage && m.listResponseMessage.singleSelectReply && m.listResponseMessage.singleSelectReply.selectedRowId) ||
    (m.templateButtonReplyMessage && m.templateButtonReplyMessage.selectedId) ||
    ""
  );
}

function contextInfoOf(m) {
  if (!m) return null;
  for (const k of Object.keys(m)) {
    const v = m[k];
    if (v && typeof v === "object" && v.contextInfo) return v.contextInfo;
  }
  return null;
}

const num = (v) => {
  if (v == null) return 0;
  if (typeof v === "object" && typeof v.toNumber === "function") return v.toNumber();
  if (typeof v === "object" && "low" in v) return Number(v.low);
  return Number(v) || 0;
};

const MEDIA_TYPES = {
  imageMessage: "photo",
  videoMessage: "video",
  ptvMessage: "video",
  audioMessage: "audio",
  documentMessage: "file",
  stickerMessage: "sticker"
};

function attachmentsOf(m, messageID, mediaUrl) {
  const out = [];
  if (!m) return out;
  for (const k of Object.keys(MEDIA_TYPES)) {
    const node = m[k];
    if (!node) continue;
    const url = mediaUrl ? mediaUrl(messageID) : "";
    out.push({
      type: k === "videoMessage" && node.gifPlayback ? "animated_image" : MEDIA_TYPES[k],
      ID: messageID,
      filename: node.fileName || "",
      url,
      previewUrl: url,
      largePreviewUrl: url,
      thumbnailUrl: url,
      mimeType: node.mimetype || "",
      fileSize: num(node.fileLength),
      width: node.width || 0,
      height: node.height || 0,
      duration: node.seconds || 0,
      isVoice: !!node.ptt
    });
  }
  if (m.locationMessage) {
    const l = m.locationMessage;
    out.push({
      type: "location",
      ID: messageID,
      latitude: l.degreesLatitude,
      longitude: l.degreesLongitude,
      address: l.address || "",
      url: `https://maps.google.com/?q=${l.degreesLatitude},${l.degreesLongitude}`
    });
  }
  return out;
}

async function mentionsAndBody(msg, body) {
  const ci = contextInfoOf(msg);
  const mentions = {};
  let text = body || "";
  const list = (ci && ci.mentionedJid) || [];
  for (const jid of list) {
    await S.ensureResolved(jid);
    S.rememberJid(jid);
    const id = S.idFromJid(jid);
    const name = S.displayName(id);
    mentions[id] = "@" + name;
    const user = S.splitJid(jid).user;
    if (user && text.includes("@" + user)) text = text.split("@" + user).join("@" + name);
  }
  return { mentions, body: text };
}

function baseEvent(fields) {
  return Object.assign({ isGroup: true, participantIDs: [], timestamp: String(Date.now()), isWhatsApp: true }, fields);
}

/** @param ctx {mediaUrl(id), maxAgeSec, invalidateGroup(jid), noteSubject(id, subject)} */
function createMapper(ctx = {}) {
  const seenReactions = new Map();
  const lastSubject = new Map();
  let evCounter = 0;

  const newEventId = (p) => `${p}:${Date.now()}:${++evCounter}`;

  function reactionSeen(key) {
    const now = Date.now();
    const at = seenReactions.get(key);
    seenReactions.set(key, now);
    if (seenReactions.size > 500) {
      for (const [k, t] of seenReactions) if (now - t > 60000) seenReactions.delete(k);
    }
    return at !== undefined && now - at < 15000;
  }

  async function reactionEvent(targetKey, reactorJid, text, tsMs, fallbackRemote) {
    if (!text) return null;
    await S.ensureResolved(reactorJid);
    S.rememberJid(reactorJid);
    const reactorID = S.idFromJid(reactorJid);
    if (S.isBotId(reactorID)) return null;
    const remote = (targetKey && targetKey.remoteJid) || fallbackRemote;
    S.rememberJid(remote);
    const threadID = S.idFromJid(remote);
    const messageID = targetKey && targetKey.id;
    if (!messageID) return null;
    if (reactionSeen(`${reactorID}|${messageID}|${text}`)) return null;
    return {
      type: "message_reaction",
      threadID,
      messageID,
      senderID: reactorID,
      userID: reactorID,
      reaction: text,
      timestamp: String(tsMs || Date.now()),
      isGroup: S.isGroupJid(remote),
      isWhatsApp: true
    };
  }

  async function mapMessage(m) {
    const key = m.key || {};
    const remote = key.remoteJid;
    if (!remote) return [];
    if (remote === "status@broadcast" || remote.endsWith("@broadcast") || remote.endsWith("@newsletter")) return [];

    const isGroup = S.isGroupJid(remote);
    S.learnMapping(key.participant, key.participantAlt || key.participantPn || key.senderPn);
    S.learnMapping(remote, key.remoteJidAlt);
    await S.ensureResolved(remote);
    if (key.participant) await S.ensureResolved(key.participant);
    S.rememberJid(remote);
    if (key.participant) S.rememberJid(key.participant);

    const threadID = S.idFromJid(remote);
    const senderJid = isGroup ? key.participant || m.participant : remote;
    const senderID = S.idFromJid(senderJid);
    const tsSec = num(m.messageTimestamp);

    // গ্রুপ স্টাব (যেমন: গ্রুপের ছবি বদল)
    if (!m.message) {
      const st = m.messageStubType;
      if (isGroup && (st === 22 || st === "GROUP_CHANGE_ICON")) {
        ctx.invalidateGroup && ctx.invalidateGroup(remote);
        return [baseEvent({
          type: "event",
          threadID,
          senderID,
          author: senderID,
          logMessageType: "log:thread-image",
          logMessageData: {},
          logMessageBody: "",
          logMessageId: key.id ? "icon:" + key.id : newEventId("icon")
        })];
      }
      return [];
    }

    if (key.fromMe) {
      S.putMsg({ key, message: m.message, jid: remote, threadID, senderID });
      return [];
    }

    if (m.pushName) S.setName(senderID, m.pushName);
    S.putMsg({ key, message: m.message, jid: remote, threadID, senderID, pushName: m.pushName });

    if (ctx.maxAgeSec && tsSec && Date.now() / 1000 - tsSec > ctx.maxAgeSec) return [];

    const msg = unwrap(m.message);
    const tsMs = tsSec ? tsSec * 1000 : Date.now();

    if (msg.protocolMessage) {
      const p = msg.protocolMessage;
      if ((p.type === 0 || p.type === "REVOKE") && p.key && p.key.id) {
        return [{
          type: "message_unsend",
          threadID,
          senderID,
          messageID: p.key.id,
          deletionTimestamp: tsMs,
          timestamp: String(tsMs),
          isGroup,
          isWhatsApp: true
        }];
      }
      return [];
    }

    if (msg.reactionMessage) {
      const r = msg.reactionMessage;
      const ev = await reactionEvent(r.key, senderJid, r.text, tsMs, remote);
      return ev ? [ev] : [];
    }

    const rawBody = bodyOf(msg);
    const { mentions, body } = await mentionsAndBody(msg, rawBody);
    const attachments = attachmentsOf(msg, key.id, ctx.mediaUrl);
    if (!body && attachments.length === 0) return [];

    const event = {
      type: "message",
      senderID,
      threadID,
      messageID: key.id,
      body,
      attachments,
      mentions,
      timestamp: String(tsMs),
      isGroup,
      participantIDs: [],
      isWhatsApp: true,
      waKey: key
    };

    const ci = contextInfoOf(msg);
    if (ci && ci.stanzaId && ci.quotedMessage) {
      const qJid = ci.participant || remote;
      await S.ensureResolved(qJid);
      S.rememberJid(qJid);
      const qSender = S.idFromJid(qJid);
      const qMsg = unwrap(ci.quotedMessage);
      if (!S.hasMsg(ci.stanzaId)) {
        S.putMsg({
          key: { remoteJid: remote, id: ci.stanzaId, participant: isGroup ? qJid : undefined, fromMe: S.isBotId(qSender) },
          message: ci.quotedMessage,
          jid: remote,
          threadID,
          senderID: qSender
        });
      }
      event.type = "message_reply";
      event.messageReply = {
        senderID: qSender,
        threadID,
        messageID: ci.stanzaId,
        body: bodyOf(qMsg),
        attachments: attachmentsOf(qMsg, ci.stanzaId, ctx.mediaUrl),
        mentions: {},
        timestamp: String(tsMs),
        isGroup
      };
    }
    return [event];
  }

  async function fromUpsert(upsert) {
    const out = [];
    if (!upsert || upsert.type === "append") return out;
    for (const m of upsert.messages || []) {
      try {
        out.push(...(await mapMessage(m)));
      } catch (e) {
        console.log("[WA-EVENTS] map error:", e && e.message);
      }
    }
    return out;
  }

  async function fromReactions(list) {
    const out = [];
    for (const r of list || []) {
      try {
        const rk = r.reaction && r.reaction.key;
        if (!rk || rk.fromMe) continue;
        const reactorJid = rk.participant || rk.remoteJid;
        const ev = await reactionEvent(r.key, reactorJid, r.reaction && r.reaction.text, num(r.reaction && r.reaction.senderTimestampMs) || Date.now(), r.key && r.key.remoteJid);
        if (ev) out.push(ev);
      } catch (e) {
        console.log("[WA-EVENTS] reaction error:", e && e.message);
      }
    }
    return out;
  }

  async function pJid(p) {
    if (!p) return "";
    if (typeof p === "string") { await S.ensureResolved(p); return p; }
    const id = p.id || p.jid || p.lid || "";
    S.learnMapping(p.lid || id, p.phoneNumber || p.pn || p.jid);
    S.learnMapping(id, p.phoneNumber || p.pn);
    await S.ensureResolved(id);
    return id;
  }

  async function fromGroupParticipants(upd) {
    const out = [];
    try {
      const { id, author, participants, action } = upd || {};
      if (!id) return out;
      S.rememberJid(id);
      ctx.invalidateGroup && ctx.invalidateGroup(id);
      const threadID = S.idFromJid(id);
      const authorJid = await pJid(author);
      const jids = [];
      for (const p of participants || []) {
        const j = await pJid(p);
        if (!j) continue;
        S.rememberJid(j);
        jids.push(j);
      }
      if (authorJid) S.rememberJid(authorJid);
      const ids = jids.map((j) => S.idFromJid(j));
      const authorID = authorJid ? S.idFromJid(authorJid) : ids[0] || "";

      if (action === "add") {
        out.push(baseEvent({
          type: "event",
          threadID,
          senderID: authorID,
          author: authorID,
          logMessageType: "log:subscribe",
          logMessageData: {
            addedParticipants: ids.map((pid) => ({
              userFbId: pid,
              fullName: S.displayName(pid),
              firstName: S.displayName(pid)
            }))
          },
          logMessageBody: "",
          logMessageId: newEventId("add")
        }));
      } else if (action === "remove") {
        for (const pid of ids) {
          out.push(baseEvent({
            type: "event",
            threadID,
            senderID: authorID || pid,
            author: authorID || pid,
            logMessageType: "log:unsubscribe",
            logMessageData: { leftParticipantFbId: pid },
            logMessageBody: "",
            logMessageId: newEventId("rm")
          }));
        }
      } else if (action === "promote" || action === "demote") {
        for (const pid of ids) {
          out.push(baseEvent({
            type: "event",
            threadID,
            senderID: authorID || pid,
            author: authorID || pid,
            logMessageType: "log:thread-admins",
            logMessageData: { TARGET_ID: pid, ADMIN_EVENT: action === "promote" ? "add_admin" : "remove_admin" },
            logMessageBody: "",
            logMessageId: newEventId("adm")
          }));
        }
      }
    } catch (e) {
      console.log("[WA-EVENTS] participants error:", e && e.message);
    }
    return out;
  }

  /** ctx.noteSubject দিয়ে জানা গ্রুপের নাম; বদলালে তবেই ইভেন্ট (শুরুর sync-এ ভুল ইভেন্ট আটকাতে) */
  function noteSubject(threadID, subject) {
    if (subject != null) lastSubject.set(String(threadID), String(subject));
  }

  async function fromGroupsUpdate(list) {
    const out = [];
    for (const u of list || []) {
      try {
        if (!u || !u.id) continue;
        S.rememberJid(u.id);
        ctx.invalidateGroup && ctx.invalidateGroup(u.id);
        const threadID = S.idFromJid(u.id);
        const authorJid = u.author ? await pJid(u.author) : "";
        if (authorJid) S.rememberJid(authorJid);
        const authorID = authorJid ? S.idFromJid(authorJid) : "";

        if (u.subject !== undefined && u.subject !== null) {
          const prev = lastSubject.get(threadID);
          lastSubject.set(threadID, String(u.subject));
          if (authorID && prev !== undefined && prev !== String(u.subject)) {
            out.push(baseEvent({
              type: "event",
              threadID,
              senderID: authorID,
              author: authorID,
              logMessageType: "log:thread-name",
              logMessageData: { name: u.subject },
              logMessageBody: "",
              logMessageId: newEventId("name")
            }));
          }
        }
        if (u.joinApprovalMode !== undefined && authorID) {
          out.push(baseEvent({
            type: "event",
            threadID,
            senderID: authorID,
            author: authorID,
            logMessageType: "log:thread-approval-mode",
            logMessageData: { APPROVAL_MODE: u.joinApprovalMode ? 1 : 0 },
            logMessageBody: "",
            logMessageId: newEventId("appr")
          }));
        }
      } catch (e) {
        console.log("[WA-EVENTS] groups.update error:", e && e.message);
      }
    }
    return out;
  }

  function learnContacts(list) {
    for (const c of list || []) {
      try {
        if (!c || !c.id) continue;
        S.learnMapping(c.id, c.lid || c.phoneNumber || c.pn);
        const nm = c.name || c.notify || c.verifiedName;
        if (nm) S.setName(S.idFromJid(c.id), nm);
      } catch (_) {}
    }
  }

  return { fromUpsert, fromReactions, fromGroupParticipants, fromGroupsUpdate, learnContacts, noteSubject };
}

module.exports = { createMapper, unwrap, bodyOf, contextInfoOf, attachmentsOf };
