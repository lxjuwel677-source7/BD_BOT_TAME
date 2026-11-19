<p align="center"><img src="assets/juwel-photo-float.svg" alt="MR JUWEL" width="320"/></p>

# 🤖 MR JUWEL — WhatsApp Bot (Baileys)

**Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐**

> ⚠️ ক্রেডিট লাইন (README নয়, কোডের ভেতরের) বদলালে বা মুছলে বট চালু হবে না।
> যেসব জায়গায় ক্রেডিট আছে: `config.json` → `Author`, `Script/commands/Bot.js` → `credits`, `includes/whatsapp/credit.js`।

আগের Messenger বট এখন **WhatsApp বট**। `Script/commands` ও `Script/events`-এর কমান্ড/ইভেন্ট ফাইল (Mirai + GoatBot স্টাইল) আগের মতোই লোড হয়। আমরা শুধু নিচের লেয়ার বদলেছি: Facebook লগইন → WhatsApp (Baileys)।

## ⚙️ সেটিংস (আগে থেকেই বসানো)
| বিষয় | মান |
|---|---|
| বট নাম্বার | `+8801780943813` |
| অ্যাডমিন নাম্বার | `8801943488192` |
| অ্যাডমিন UID (LID) | `108031513764085` |
| প্রিফিক্স | `.` |

- **যে নাম্বার দিয়ে বট চলবে** → শুধু `bot-number.json` (আগের appstate.json-এর মতো আলাদা ফাইল)।
- **অ্যাডমিন, প্রিফিক্স, বটের নাম ইত্যাদি** → `config.json` (`ADMINBOT`, `DEVELOPER`)। Railway-তে চাইলে Variables দিয়েও বদলানো যায়: `WA_BOT_NUMBER`, `WA_ADMINS` (কমা দিয়ে), `WA_SESSION_DIR` (ঐচ্ছিক)।

## 🚀 চালানোর ধাপ (Railway / Render) — Volume লাগবে না
1. `bot-number.json`-এ বট নাম্বার আছে কিনা দেখুন (কান্ট্রি কোডসহ, `+` ছাড়া)।
2. জিপ GitHub-এ **Private** repo-তে আপলোড করে Railway/Render-এ ডিপ্লয় দিন।
3. **Logs** খুলুন — **গোলাপি (pink) ফ্রেমে ৮টা সংখ্যার কোড** আসবে, সাথে কত সেকেন্ড সময় আছে। (একটা কোড ২ মিনিট থাকে; শেষ হলে লাল EXPIRED লেখা আসে, তারপর নতুন কোড।)
4. বট নাম্বারের WhatsApp খুলুন → Settings → **Linked devices** → Link a device → **Link with phone number instead** → কোডটা বসান।
5. লগে `WHATSAPP CONNECTED ✔` এলে চালু। গ্রুপে `.help` লিখে দেখুন।

### ℹ️ সেশন/কুকি কোথাও পাঠানো হয় না
- বট চালু হলে সেশন Telegram, অ্যাডমিনের ইনবক্স বা লগে **পাঠানো হয় না**; `WP_TOKEN` / `WA_SESSION` / `wa-session.txt` কিছুই লাগে না।
- শুধু `bot-number.json`-এ নাম্বার বসান → ডিপ্লয় → লগের ৮টা কোড WhatsApp-এ বসান।
- Volume ছাড়া রিডিপ্লয়/রিস্টার্ট দিলে সেশন মুছে যায়, তখন লগে নতুন ৮টা কোড আসবে — আবার বসাতে হবে। (বারবার না বসাতে চাইলে Railway-তে Volume যোগ করুন।)

### 📱 ব্রাউজারে Pairing Code (`/pair`)
- ডিপ্লয় করা লিংকের শেষে `/pair` যোগ করে খুললেই ৮-অক্ষরের কোড, মেয়াদের কাউন্টডাউন ও কানেক্ট স্ট্যাটাস দেখা যায় (লগ খুলতে হয় না)।
- চাইলে লিংক সুরক্ষিত করুন: env `PAIR_KEY=গোপন` দিলে লিংক হবে `/pair?key=গোপন`।

### 🔒 বট ১০-১২ ঘণ্টায় বন্ধ/লগআউট হলে
- সবচেয়ে বড় কারণ: **সেশন স্থায়ী ডিস্কে নেই**। Railway/Render রিস্টার্ট বা রিডিপ্লয় দিলে ফাইল মুছে যায় → সেশন হারায় → বট কোডের অপেক্ষায় বসে থাকে।
  - **Railway:** Service → Settings → Volumes → Add Volume (যেকোনো মাউন্ট পাথ)। সেশন নিজে থেকেই ওই Volume-এ সেভ হবে (`RAILWAY_VOLUME_MOUNT_PATH` অটো ধরা হয়)।
  - **Render:** Disk যোগ করে env দিন `WA_SESSION_DIR=/var/data/wa_session` (মাউন্ট পাথ অনুযায়ী)।
- একই সেশন দুই জায়গায় চালালে (পুরনো ডিপ্লয় বন্ধ না করে নতুন, বা লোকাল + হোস্ট) WhatsApp ডিভাইস লগআউট করে দেয়। লগে `[WA-CONFLICT]` দেখলে অন্য ইনস্ট্যান্স বন্ধ করুন।
- কোডে যা ঠিক করা হয়েছে: একসাথে দুই সকেট খোলা বন্ধ; 401 পেলে সঙ্গে সঙ্গে সেশন না মুছে একবার রিট্রাই; 440/403 এ ঘনঘন না ঢুকে ধীরে চেষ্টা (রেস্ট্রিক্ট হলে ১০ মিনিট পর পর)।
- লগে `Connection closed (code …)` লাইনটাই আসল কারণ বলে — সমস্যা আবার হলে ওই লাইন দেখুন।

### 🔔 অ্যাডমিন ইনবক্সে নোটিশ (juwelalert)
- `config.json`-এর `ADMINBOT`-এ আপনার নাম্বার (কান্ট্রি কোডসহ, + ছাড়া) থাকলে বট **সত্যিই কানেক্ট হওয়ার পর** আপনার WhatsApp ইনবক্সে STARTED নোটিশ দেয়। আগে বন্ধ থাকলে BACK ONLINE + কতক্ষণ বন্ধ ছিল দেখায়।
- `.juwelalert` = অবস্থা, `.juwelalert test` = টেস্ট নোটিশ (ডেলিভারি রিপোর্টসহ)।
- বট নিজে লগআউট থাকলে WhatsApp দিয়ে কিছু পাঠানো সম্ভব না; তখনও নোটিশ পেতে চাইলে নিজের Telegram বট দিন: env `JUWEL_TG_TOKEN` ও `JUWEL_TG_CHAT`।

### 🆕 নতুন কমান্ড
- **গ্রুপ:** `warn` (৩ warn = অটো কিক; `warn list/check/remove/clear/limit`), `mute` / `unmute` / `mutelist`, `antidelete on/off`
- **মিডিয়া:** `sticker` (ছবি/GIF/ভিডিওতে রিপ্লাই; `crop` দিলে মাঝখান কাটবে), `dl <লিংক>` (TikTok/Facebook/Instagram…)
- **ইকোনমি/গেম:** `balance`, `pay`, `work`, `slot`, `flip`, `dice`, `rps` (ডেইলি = `daily`, লিডারবোর্ড = `top money`)
- warn/mute/antidelete চালাতে বটকে গ্রুপ অ্যাডমিন বানাতে হবে (কিক ও অন্যের মেসেজ ডিলিটের জন্য)। ভিডিও স্টিকারে ffmpeg লাগে (`ffmpeg-static` অপশনাল হিসেবে আছে)।

### 🛡️ ব্যান/রেস্ট্রিক্ট ঝুঁকি কমাতে বটে যা আছে
- মেসেজের মাঝে র‍্যান্ডম বিরতি, প্রতি মিনিটে সর্বোচ্চ ২৫টি (`MAX_PER_MINUTE`), "typing..." দেখানো।
- অচেনা নাম্বারে ইনবক্স পাঠানো বন্ধ; বারবার কোড/রিকানেক্ট করলে ধীরে ধীরে বিরতি বাড়ে।
- তবু **ব্যান হবে না এমন গ্যারান্টি নেই** (Baileys অনানুষ্ঠানিক)। নতুন/কম-ব্যবহৃত নাম্বার, গ্রুপে স্প্যাম, ব্রডকাস্ট কমান্ড, বেশি অটো-রিপ্লাই ঝুঁকি বাড়ায়। নাম্বারটা নিয়মিত ফোনে ব্যবহার করুন।

লোকাল পিসিতে: `npm install` তারপর `npm start` (Node 22)।

## 🔁 কীভাবে কাজ করে
- `includes/login/login.js` → WhatsApp লগইন (Pairing Code), সেশন `wa_session/`-এ।
- `includes/whatsapp/api.js` → কমান্ডের `api.sendMessage / getThreadInfo / getUserInfo / unsendMessage / setMessageReaction / removeUserFromGroup / addUserToGroup / changeAdminStatus / setTitle / changeGroupImage / editMessage ...` সবই WhatsApp দিয়ে।
- `includes/whatsapp/events.js` → মেসেজ, রিপ্লাই, রিঅ্যাকশন, unsend, গ্রুপে জয়েন/লিভ/অ্যাডমিন/নাম বদল → আগের ইভেন্ট ফরম্যাটে।
- `includes/whatsapp/shims.js` → `graph.facebook.com/<uid>/picture` লিংক WhatsApp প্রোফাইল ছবিতে ঘুরে যায় (ছবি-বানানো কমান্ডগুলোর জন্য)।
- ইউজার আইডি = ফোন নাম্বার (`880...`); না পেলে LID নাম্বার। তাই অ্যাডমিন হিসেবে দুটোই দেওয়া আছে।

## ⚠️ যা WhatsApp-এ নেই / সীমাবদ্ধতা
- Facebook-only ফিচার (nickname, থিম/কালার/ইমোজি বদল, unfriend, পোস্ট রিঅ্যাকশন, FB প্রোফাইল/কভার/টোকেন-নির্ভর কমান্ড) কাজ করবে না — ক্র্যাশ না করে ব্যর্থ হবে।
- যেসব কমান্ড ছবির লিংক বাইরের সার্ভিসে (4k, removebg ইত্যাদি) পাঠায়, রিপ্লাই করা ছবির লিংক লোকাল তাই সেগুলো সীমিত।
- বট WhatsApp-এ স্প্যাম করলে নাম্বার ব্যান হতে পারে — তাই মেসেজের মাঝে ছোট বিরতি (`SEND_GAP_MS`) আছে। এটা Baileys (অনানুষ্ঠানিক) — ব্যান ঝুঁকি আপনার।

## 🛠 সমস্যা হলে
- কোড আসছে না → `WA_BOT_NUMBER` ঠিক আছে কিনা (কান্ট্রি কোডসহ, `+` ছাড়া)।
- বারবার লগআউট → একই সেশন দুই জায়গায় চালাবেন না।
- অ্যাডমিন কমান্ড কাজ করছে না → লগে sender-এর আইডি দেখে `ADMINBOT`-এ যোগ করুন।

**Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐**
