<p align="center"><img src="assets/juwel-photo-float.svg" alt="MR JUWEL" width="320"/></p>

<h1 align="center">🤖 WHATSAPP CHAT BOT</h1>

<p align="center"><b>Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐</b></p>

---

## 🎬 কীভাবে WhatsApp বট বানাবেন? আগে YouTube-এ ভিডিও দেখে নিন

<p align="center">
  <a href="https://youtu.be/GFmo9oLn6sI"><img src="assets/tutorial-thumbnail.png" alt="কিভাবে WhatsApp Bot বানাবেন?" width="85%"/></a>
</p>

<p align="center"><b>▶️ থাম্বনেইলে ক্লিক করে YouTube-এ দেখুন</b></p>

---

## 🚀 কীভাবে চালাবেন

1. `bot-number.json` ফাইলে আপনার বট নাম্বার বসান (কান্ট্রি কোডসহ, `+` ছাড়া)।
2. `config.json`-এ `ADMINBOT` আর `DEVELOPER`-এ আপনার নাম্বার দিন।
3. প্রজেক্ট Railway বা Render-এ রান দিন।
4. **Logs** খুলুন — **গোলাপি বর্ডারের ভেতরে ৮ অক্ষরের কোড** আসবে।
5. WhatsApp খুলুন → **Linked devices** → **Link with phone number instead** → কোডটা বসান।

> ⏱️ কোড বসাতে হবে **২ মিনিটের মধ্যে**। সময় শেষ হলে নতুন কোড আসবে।

কানেক্ট হলেই বট চালু। 🎉

---

## 💾 রিডিপ্লয়ে সেশন টেকানো (প্রতিবার নতুন কোড লাগবে না) — ফ্রি Upstash Redis

ডিস্কহীন হোস্টে (Render ফ্রি) প্রতি ডিপ্লয়ে সেশন মুছে যায় → প্রতিবার নতুন কোড, আর ফোনের **Linked devices**-এ একটা করে ডিভাইস জমে। সীমা পূর্ণ হলে WhatsApp আর লিংক নেয় না। এটা ঠেকাতে সেশন Redis-এ রাখা হয়:

1. https://upstash.com → ফ্রি অ্যাকাউন্ট → **Create Database (Redis)**
2. **REST API** ট্যাব থেকে `UPSTASH_REDIS_REST_URL` ও `UPSTASH_REDIS_REST_TOKEN` কপি করুন
3. Render → Environment-এ এই দুটো দিন (অথবা `bot-number.json`-এ — শুধু প্রাইভেট রিপোতে)

একবার লিংক হলে পরের ডিপ্লয়ে বট নিজেই আগের সেশনে ফিরে আসে। (Railway Volume/Render Disk থাকলে এটা লাগবে না।)

---

## 🛑 বট অফ হলে রানও অফ (পুরনো রান আর বেঁচে থাকবে না)

আগে বট বন্ধ হলে বা রিডিপ্লয় দিলে পুরনো রান বেঁচে থাকত, আর নতুন রানে কোড বসালে দুই রান একই সেশন নিয়ে টানাটানি করত (already linked / লগআউট)। এখন:

- WhatsApp **৫ মিনিট** (`WA_OFFLINE_SHUTDOWN_MIN`) অফলাইন থাকলে পুরো রান নিজে বন্ধ হয়।
- অন্য রান সেশন নিয়ে নিলে (code 440) পুরনো রান **৩০ সেকেন্ড** পর নিজে বন্ধ হয়, আর ঢোকার চেষ্টা করে না।
- হোস্ট বন্ধ করার সময় (SIGTERM) সকেট সাথে সাথে ছেড়ে দেয়।
- কখনো লিংক না হওয়া রান **১০ মিনিট** (`PAIR_WAIT_SHUTDOWN_MIN`) পর নিজে বন্ধ হয়। ভুলে যাওয়া পুরনো রান নতুন কোড চেয়ে চেয়ে আপনার সামনের কোড বাতিল করতে পারে না।

**কিছু সেট করা লাগবে না** — সব ডিফল্ট `bot-number.json`-এ বসানো আছে (`OFFLINE_SHUTDOWN_MIN`, `REPLACED_ACTION`, `REPLACED_SHUTDOWN_SEC`)। আগের রান নিষ্ক্রিয়/বন্ধ হয়ে যায়, তাই নতুন রানে কোড বসালে আর "already linked" হয় না।

- Railway-তে প্রসেস exit করে (`railway.json`-এ `ON_FAILURE`, তাই আর রিস্টার্ট হয় না)।
- Render-এ প্রসেস exit করলে Render নিজে আবার চালু করে, তাই সেখানে রান "স্ট্যান্ডবাই" হয় — WhatsApp-এ আর ঢোকে না, সেলফ-পিংও বন্ধ। নতুন রান/ডিপ্লয় দিলে এটা বদলে যায়।
- *ঐচ্ছিক:* Render-এও পুরোপুরি Suspend চাইলে ENV-এ `RENDER_API_KEY` (Railway-তে `RAILWAY_API_TOKEN`) দিন।

ENV দিয়েও বদলানো যায়: `WA_OFFLINE_SHUTDOWN_MIN` (০ = বন্ধ), `WA_REPLACED_ACTION=retry`, `WA_REPLACED_SHUTDOWN_SEC`।

> 💡 রিডিপ্লয়ে সেশন না হারাতে Railway Volume / Render Disk যোগ করুন — তাহলে বারবার নতুন কোড লাগবে না।

---

## 📞 যোগাযোগ ও সাপোর্ট

<p align="center">
  কোনো সাহায্য লাগলে নিচের বাটনে চাপ দিন।<br/>
  বিশেষ প্রয়োজন ছাড়া অ্যাডমিনকে বিরক্ত করবেন না। ধন্যবাদ! 🙏
</p>

<p align="center">
  <a href="https://wa.me/8801943488192?text=Assalamualaikum%20Admin%20Need%20Help%20Please"><img src="assets/whatsapp.svg" alt="WhatsApp" width="240"/></a>
  <a href="https://chat.whatsapp.com/JyNk3HOYGZSA86zsj8nZUQ"><img src="assets/whatsapp-group.svg" alt="WhatsApp Support Group" width="240"/></a>
  <a href="https://t.me/mrjuwel2025"><img src="assets/telegram.svg" alt="Telegram" width="240"/></a>
  <a href="https://t.me/bdbotteam2"><img src="assets/telegram-group.svg" alt="Telegram Group" width="240"/></a>
</p>
<p align="center">
  <a href="mailto:mrjuwel315@gmail.com"><img src="assets/gmail.svg" alt="Gmail" width="240"/></a>
  <a href="https://m.me/j/bUq30eov7FMa149R/?send_source=gc%3Acopy_invite_link_t"><img src="assets/messenger-group.svg" alt="Messenger Support Group" width="300"/></a>
</p>

---

<p align="center"><b>Made with ❤️ by 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐</b></p>

---

## ✅ "already linked" সমস্যার ফিক্স (2026-12-21)

আগে যা হতো: প্রথমবার কোড বসালে বট চলত, কিন্তু বট বন্ধ/লগআউট/নাম্বার বদলের পর আবার রান দিলে নতুন কোড বসালে WhatsApp বলত **"already linked"**। কারণ, আগেরবারের অর্ধেক-লিংক হওয়া বা পুরনো নাম্বারের সেশন (`wa_session` ফোল্ডার / Redis) রয়ে যেত, আর নতুন কোড ওই পুরনো পরিচয়েই চাওয়া হতো।

এখন যা হবে:

- **নাম্বার বদলালে** (`bot-number.json`-এ নতুন নাম্বার) পুরনো সেশন নিজে নিজে মুছে নতুন কোড আসবে।
- **লগআউট হলে** সেশন লোকাল + Redis দুই জায়গা থেকেই মুছে যাবে, পরের রানে নতুন কোড কাজ করবে।
- **কোড বসানোর আগেই বট বন্ধ হয়ে গেলে** পরের রানে সম্পূর্ণ নতুন সেশনে নতুন কোড আসবে (আগের কোডটা আর বসাবেন না, শুধু সর্বশেষ কোডটা বসান)।
- অর্ধেক-লিংক সেশন আর Redis-এ সেভ হয় না, তাই মরা সেশন ফিরে আসতে পারে না।

> ⚠️ একই বট **একসাথে দুই জায়গায়** (যেমন GitHub Actions + Render দুটোতেই) চালাবেন না। দুই রান একসাথে কোড চাইলে একটার কোড আরেকটা বাতিল করে দেয় — তখনও "already linked / couldn't link" আসে। পুরনো রান পুরোপুরি বন্ধ করে তারপর নতুন রান দিন।
>
> ⚠️ ফোনের **Linked devices**-এ পুরনো বট ডিভাইস জমে থাকলে সেগুলো মুছে দিন (সীমা পূর্ণ হলে নতুন লিংক নেয় না)।
>
> 🔐 `UPSTASH_REDIS_REST_TOKEN` কখনো পাবলিক রিপো/`bot-number.json`-এ বসাবেন না — Render/Railway-এর **Environment**-এ দিন। আগে টোকেন পাবলিক রিপোতে গিয়ে থাকলে Upstash থেকে টোকেনটা **reset/rotate** করে নিন।

---

## 🔥 দিনের পর দিন চলা + অ্যাডমিন নোটিফাই (2026-12-21)

আগে বট ৫ মিনিট অফলাইন থাকলেই পুরো রান নিজে বন্ধ হয়ে যেত — তাই বট বেশিদিন চলত না। এখন:

- **অফলাইন হলেও রান বন্ধ হবে না** (`OFFLINE_SHUTDOWN_MIN: 0`) — নিজে নিজে রিকানেক্ট করে চলতেই থাকবে।
- **Watchdog:** সংযোগ আটকে গেলে/মরে গেলে নিজে নিজে নতুন করে connect করে, হাতে রিস্টার্ট লাগে না।
- **Keepalive:** Render/Railway দুটোতেই প্রতি ৪ মিনিটে নিজেকে পিং করে, যাতে হোস্ট ঘুম পাড়িয়ে না দেয়।
- **কোড বসানোর সময় ৬০ মিনিট** (`PAIR_WAIT_SHUTDOWN_MIN: 60`) — তাড়াহুড়া নেই।
- **অ্যাডমিন নোটিফাই:** বট চালু হলেই অ্যাডমিনের ইনবক্সে মেসেজ যাবে — বট নাম্বার, কয়টা গ্রুপে অ্যাড আছে, কমান্ড সংখ্যা, হোস্ট, সময়। অ্যাডমিন নাম্বার `config.json`-এর `ADMINBOT` থেকেই নেওয়া হয়, আলাদা কিছু সেট করা লাগবে না। বন্ধ করতে চাইলে `bot-number.json`-এ `"NOTIFY_ADMIN": false`।

### শুধু কোড বসালেই হবে, আর কিছু না

1. Render/Railway-তে রান দিন।
2. Logs-এ (বা `/pair` পেজে) ৮-অক্ষরের কোড আসবে।
3. WhatsApp → Linked devices → Link with phone number instead → কোড বসান। ব্যাস।

> ⚠️ সতর্কতা: Render ফ্রি-তে **রিডিপ্লয়/রিস্টার্ট দিলে** সেশন মুছে যেতে পারে (স্থায়ী ডিস্ক নেই), তখন আবার কোড বসাতে হবে। একবার চালু করে **বন্ধ/রিডিপ্লয় না দিলে** দিনের পর দিন চলবে। রিডিপ্লয়েও কোড না চাইলে একবারই Upstash Redis-এর দুটো ENV বসিয়ে দিন (উপরে দেখুন) অথবা Railway Volume যোগ করুন।

---

## 🔀 Messenger বটের Script এখন WhatsApp-এ (2026-12-21)

এই সংস্করণে WhatsApp বটের পুরনো `Script/` ফোল্ডার সরিয়ে **BD-BOT-TEAM (Messenger) বটের `Script/`** বসানো হয়েছে:

- **135টা command + 8টা event** — Messenger বটে যা যা ছিল, সবই এখন WhatsApp-এ চলবে।
- WhatsApp-এর আগের বাড়তি commandগুলো আর নেই (শুধু Messenger-এর সেটটাই আছে)।
- `config.json` আর `bot-number.json` WhatsApp-এরটাই রাখা হয়েছে, তাই অ্যাডমিন নোটিফাই/নাম্বার আগের মতোই কাজ করবে।
- Messenger-এর পুরনো ডাটা (thread count, fishing data) পরিষ্কার করে দেওয়া হয়েছে, ফন্ট/ছবি রাখা হয়েছে।
- `jimp` প্যাকেজ যোগ করা হয়েছে (edit/lv কমান্ডের জন্য লাগত, আগে ছিল না)।

> কিছু command Facebook-এর নিজস্ব ফিচার ব্যবহার করে (যেমন thread color/emoji, nickname) — WhatsApp-এ সেগুলো নেই, ওই অংশগুলো বট ভদ্রভাবে এড়িয়ে যাবে, বট বন্ধ হবে না।
