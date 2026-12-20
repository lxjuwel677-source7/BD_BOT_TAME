/**
 * Cookie Guardian — ইনস্টলের সময় ব্রাউজার নামানো। Credit: 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
 * ব্রাউজার node_modules-এর ভেতরে নামে (PLAYWRIGHT_BROWSERS_PATH=0), তাই Render/Railway-তে রান-টাইমেও থাকে।
 * কোনো কারণে ব্যর্থ হলেও ইনস্টল আটকায় না (বট ব্রাউজার ছাড়াই চলবে)।
 */
'use strict';
const { spawnSync } = require('child_process');
process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || '0';
const run = (args) => spawnSync('npx', ['--yes', 'playwright', ...args], { stdio: 'inherit', env: process.env });
let r = run(['install', '--with-deps', 'chromium']);
if (r.status !== 0) r = run(['install', 'chromium']);
if (r.status !== 0) console.log('[guardian] ব্রাউজার ইনস্টল হয়নি — অটো-লগইন চালু হলে বট নিজে আবার চেষ্টা করবে');
process.exit(0);
