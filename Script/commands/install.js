const axios = require("axios");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

module.exports.config = {
 name: "install",
 version: "2.2.0",
 hasPermission: 2,
 credits: "乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐",
 usePrefix: true,
 description: "Install/Overwrite JS file + Auto Reload + Permission Lock",
 commandCategory: "utility",
 usages: "[file name] [link/code]",
 cooldowns: 5
};

// ---------- Font (monospace: 𝙰𝙱𝙲𝙳 / 𝚊𝚋𝚌𝚍 / 𝟶𝟷𝟸𝟹) ----------
function font(str) {
 return String(str).replace(/[A-Za-z0-9]/g, (ch) => {
 const c = ch.charCodeAt(0);
 if (c >= 65 && c <= 90) return String.fromCodePoint(0x1d670 + (c - 65));
 if (c >= 97 && c <= 122) return String.fromCodePoint(0x1d68a + (c - 97));
 if (c >= 48 && c <= 57) return String.fromCodePoint(0x1d7f6 + (c - 48));
 return ch;
 });
}

const TOP = "╔═══════════════════╗";
const BOTTOM = "╚═══════════════════╝";
const frame = (text) => `${TOP}\n${text}\n${BOTTOM}`;

const OWNER_CREDIT = "MR JUWEL";
const creditFrame = () => frame(` 👑 Credits: ${OWNER_CREDIT}`);

const ALLOWED_USERS = ["61591646430352", "61591542717221", "61590000000000"];

module.exports.run = async function ({ api, event, args }) {
 const { threadID, messageID, senderID } = event;
 const send = (msg) => api.sendMessage(font(msg), threadID, messageID);
 const sendErr = (text) => send(frame(text) + "\n" + creditFrame());

 try {
 const isAllowed = ALLOWED_USERS.includes(senderID);
 const isAdmin = global.config.ADMINBOT.includes(senderID);

 if (!isAllowed && !isAdmin)
 return sendErr("❌ Only bot admins and 3 specific users can install!");

 const fileName = args[0];
 const input = args.slice(1).join(" ");

 if (!fileName || !input)
 return sendErr("⚠️ Provide file name + code/link!");

 if (fileName.includes("..") || path.isAbsolute(fileName))
 return sendErr("❌ Invalid file name!");

 if (!fileName.endsWith(".js"))
 return sendErr("⚠️ Only .js files are allowed!");

 // Get code (link or direct code)
 let code;
 if (/^(http|https):\/\/[^ "]+$/.test(input)) {
 try {
 const res = await axios.get(input);
 code = typeof res.data === "string" ? res.data : JSON.stringify(res.data, null, 2);
 } catch (e) {
 return sendErr("❌ Failed to fetch code from link!");
 }
 } else {
 code = input;
 }

 // Syntax check
 try {
 new vm.Script(code);
 } catch (e) {
 return sendErr(`❌ Syntax Error: ${e.message}`);
 }

 const filePath = path.join(__dirname, fileName);
 const isExisting = fs.existsSync(filePath);

 fs.writeFileSync(filePath, code, "utf-8");

 // Reload
 const cmdName = fileName.replace(".js", "");
 let loadedVersion = "Unknown";
 let loadedCredits = "Unknown";

 try {
 delete require.cache[require.resolve(filePath)];
 const loaded = require(filePath);
 global.client.commands.delete(cmdName);
 global.client.commands.set(cmdName, loaded);

 if (loaded.config) {
 loadedVersion = loaded.config.version || "Unknown";
 loadedCredits = loaded.config.credits || "Unknown";
 }
 } catch (e) {
 return sendErr(`⚠️ Saved but reload failed!\n${e.message}`);
 }

 const lineCount = code.split("\n").length;
 const status = isExisting ? "♻️ FILE RELOADED" : "✅ NEW FILE CREATED";

 const userInfo = await api.getUserInfo(senderID);
 const userName = (userInfo[senderID] && userInfo[senderID].name) || "Unknown";

 const mainFrame = frame(
 `${status}\n` +
 `📂 File: ${fileName}\n` +
 `📏 Lines: ${lineCount}\n` +
 `⚙️ Version: ${loadedVersion}\n` +
 `👑 Credits: ${loadedCredits}\n` +
 `👤 Installed By: ${userName}`
 );

 return send(`${mainFrame}\n${creditFrame()}`);
 } catch (err) {
 console.error(err);
 return sendErr("❌ Unexpected Error!");
 }
};
