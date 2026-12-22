module.exports.config = {
	name: "adduser",
	version: "3.1.0",
	hasPermssion: 0,
	credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
	description: "Add user to the group by link or id",
	commandCategory: "group",
	usages: "[uid / profile link]",
	cooldowns: 5
};

// ---------- Credit lock ----------
const CREDIT_KEY = "5LmbIE3wnYag4Y2d1p9SIOC9kOC9suC8j+C9i+C+gCBKVfCdhqDhjZ3Wn1fwnYag4Y2d1p9FTOqcm+C9kOC9suC8j+C9i+C+gOC/kA==";
const creditOK = () => Buffer.from(String(module.exports.config.credits), "utf8").toString("base64") === CREDIT_KEY;

// ---------- UI helpers ----------
const LINE = "━━━━━━━━━━━━━━━━━━━━";

function card(icon, title, rows = [], footer = "") {
	let msg = `╭${LINE}╮\n   ${icon} ${title}\n╰${LINE}╯\n`;
	for (const [k, v] of rows) msg += `\n  ▸ ${k}: ${v}`;
	if (footer) msg += `\n\n${LINE}\n  ${footer}`;
	return msg;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// callback ও promise দুই ধরনের fca-তেই কাজ করবে
function call(api, method, ...args) {
	return new Promise((resolve, reject) => {
		const done = (err, data) => (err ? reject(err) : resolve(data));
		const result = api[method](...args, done);
		if (result && typeof result.then === "function") result.then(resolve, reject);
	});
}

async function getName(api, id) {
	try {
		const data = await call(api, "getUserInfo", id);
		return (data && data[id] && data[id].name) || null;
	} catch (_) {
		return null;
	}
}

async function isMember(api, threadID, id) {
	try {
		const info = await call(api, "getThreadInfo", threadID);
		return info.participantIDs.map(String).includes(id);
	} catch (_) {
		return false;
	}
}

// গ্রুপের সাম্প্রতিক মেসেজে "added to the group" আছে কিনা দেখা
async function inHistory(api, threadID, id, since) {
	if (typeof api.getThreadHistory !== "function") return false;
	try {
		const list = await Promise.race([
			call(api, "getThreadHistory", threadID, 10, undefined),
			sleep(5000).then(() => [])
		]);
		return (list || []).some(m => {
			const raw = JSON.stringify(m);
			return Number(m.timestamp) >= since - 10000 &&
				/log:subscribe|participants_added/.test(raw) && raw.includes(`${id}"`);
		});
	} catch (_) {
		return false;
	}
}

// কিছু বট লাইব্রেরি join ইভেন্ট এখানে পাঠায়
const joins = new Map();
module.exports.handleEvent = function ({ event }) {
	if (!event || event.logMessageType !== "log:subscribe") return;
	for (const p of (event.logMessageData && event.logMessageData.addedParticipants) || []) {
		joins.set(`${event.threadID}:${p.userFbId}`, Date.now());
	}
};

async function isAdded(api, threadID, id, since) {
	if ((joins.get(`${threadID}:${id}`) || 0) >= since) return true;
	return (await isMember(api, threadID, id)) || (await inHistory(api, threadID, id, since));
}

// ---------- Get UID + name from profile link ----------
async function getUID(url, api) {
	if (!(url.includes("facebook.com") || url.includes("fb.com"))) return [null, null];

	try {
		if (!/^https?:\/\//.test(url)) url = "https://" + url;

		let data = await api.httpGet(url);
		const redirect = /for \(;;\);{"redirect":"(.*?)"}/.exec(data);

		if (redirect) {
			const next = redirect[1].replace(/\\/g, "").replace(/(?<=\?\s*)(.*)/, "").slice(0, -1);
			data = await api.httpGet(next);
		}

		const idMatch = /"userID":"(\d+)"/.exec(data);
		if (!idMatch) return [null, null];

		let name = null;
		try {
			const nm = data.match(/"title":"(.*?)"/s);
			if (nm) name = JSON.parse(`{"name": "${nm[1]}"}`).name || null;
		} catch (_) {}

		return [idMatch[1], name];
	} catch (_) {
		return [null, null];
	}
}

// ---------- Command ----------
module.exports.run = async function ({ api, event, args }) {
	const { threadID, messageID } = event;
	const out = msg => api.sendMessage(msg, threadID, messageID);

	if (!creditOK()) {
		return out("❌ ক্রেডিট পরিবর্তন করা হয়েছে, তাই এই কমান্ড বন্ধ।");
	}

	if (!args[0]) {
		return out(card("📌", "𝗔𝗗𝗗 𝗨𝗦𝗘𝗥", [
			["Usage", "adduser [uid]"],
			["Or", "adduser [profile link]"]
		], "Please enter 1 id / profile link."));
	}

	let id, linkName = null;
	if (/^\d+$/.test(args[0])) id = args[0];
	else [id, linkName] = await getUID(args[0], api);

	if (!id) {
		return out(card("❌", "𝗨𝗦𝗘𝗥 𝗡𝗢𝗧 𝗙𝗢𝗨𝗡𝗗", [["Status", "সঠিক UID বা প্রোফাইল লিংক দিন"]]));
	}

	let info;
	try {
		info = await call(api, "getThreadInfo", threadID);
	} catch (_) {
		return out(card("❌", "𝗘𝗥𝗥𝗢𝗥", [["Error", "গ্রুপের তথ্য পাওয়া যায়নি"]]));
	}

	const name = (await getName(api, id)) || linkName || "Facebook User";
	const rows = status => [["Name", name], ["UID", id], ["Status", status]];
	const success = () => out(card("✅", "𝗔𝗗𝗗𝗘𝗗 𝗦𝗨𝗖𝗖𝗘𝗦𝗦𝗙𝗨𝗟𝗟𝗬", rows("Added to group"), "Welcome to the group! 🎉"));
	const failed = reason => out(card("❌", "𝗔𝗗𝗗 𝗙𝗔𝗜𝗟𝗘𝗗", [...rows("Could not add"), ["Reason", reason]], "Privacy settings / blocked / invalid ID"));

	if (info.participantIDs.map(String).includes(id)) {
		return out(card("⚠️", "𝗔𝗟𝗥𝗘𝗔𝗗𝗬 𝗜𝗡 𝗚𝗥𝗢𝗨𝗣", rows("এই ইউজার আগে থেকেই গ্রুপে আছে")));
	}

	await out(card("⏳", "𝗔𝗗𝗗𝗜𝗡𝗚 𝗨𝗦𝗘𝗥", rows("অ্যাড করা হচ্ছে, অপেক্ষা করুন...")));

	const since = Date.now();
	try {
		await call(api, "addUserToGroup", id, threadID);
	} catch (e) {
		console.log("[adduser]", e);
		return failed(String((e && (e.errorDescription || e.error || e.message)) || e));
	}

	// সত্যিই অ্যাড হয়েছে কিনা যাচাই (প্রায় ১৫ সেকেন্ড)
	for (let i = 1; i <= 15; i++) {
		await sleep(1000);
		if (i % 3 === 0 && await isAdded(api, threadID, id, since)) return success();
	}

	const adminIDs = (info.adminIDs || []).map(a => String(a.id || a));
	const botID = String(api.getCurrentUserID());

	if (!info.approvalMode || adminIDs.includes(botID)) {
		return out(card("⚠️", "𝗡𝗢𝗧 𝗖𝗢𝗡𝗙𝗜𝗥𝗠𝗘𝗗", rows("রিকোয়েস্ট পাঠানো হয়েছে"), "অ্যাড হয়েছে কিনা মেম্বার লিস্টে দেখে নিন।"));
	}

	// অ্যাডমিনদের মেনশন
	let body = card("⏳", "𝗔𝗣𝗣𝗥𝗢𝗩𝗔𝗟 𝗡𝗘𝗘𝗗𝗘𝗗", rows("Pending approval"),
		"কেউ অ্যাপ্রুভ করুন, আমি এই ইউজারকে অ্যাড করেছি।") + "\n\n";
	const mentions = [];

	for (const adminID of adminIDs) {
		const tag = `@${(await getName(api, adminID)) || "Admin"}`;
		mentions.push({ tag, id: adminID, fromIndex: body.length });
		body += tag + "\n";
	}

	await out({ body, mentions });

	// অ্যাপ্রুভ হলে সাকসেস মেসেজ (১০ মিনিট পর্যন্ত)
	let tries = 0;
	const check = async () => {
		tries++;
		if (await isAdded(api, threadID, id, since)) return success();
		if (tries < 30) setTimeout(check, 20000);
	};
	setTimeout(check, 20000);
};
