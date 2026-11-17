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

### 🔁 রিডিপ্লয়ে আবার কোড লাগে না (অটো)
লিংক হওয়ার ~১৫ সেকেন্ড পর বট নিজেই সেশন আপনার **আগে থেকে দেওয়া Telegram অ্যালার্ট বটের চ্যাটে** (`config.json` → `JUWEL_ALERT`) ফাইল হিসেবে রাখে ও পিন করে, আর প্রতি ৬ ঘণ্টায় নতুন করে। পরে ডিপ্লয়/রিস্টার্টে বট ওখান থেকে নিজেই ফিরিয়ে আনে — আপনাকে কিছু করতে হয় না।
- Telegram বটে আগে একবার `/start` দিয়ে রাখুন।
- সেশন গোপন রাখুন; ওই Telegram চ্যাট অন্য কাউকে দেখাবেন না।
- Telegram কাজ না করলে লগে/অ্যাডমিনের WhatsApp-এ লম্বা লেখা আসবে — সেটা `WP_TOKEN` Variable বা `wa-session.txt`-এ বসালেও চলবে।
- (ঐচ্ছিক) `RAILWAY_API_TOKEN` দিলে Railway Variable-এও নিজে সেভ করে।
- সেশন মরে গেলে (ফোনে লিংকড ডিভাইস মুছলে/WhatsApp বাতিল করলে) নতুন কোড বসাতে হবে; তার আগে ফোনে পুরনো লিংকড ডিভাইস Log out করুন।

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
