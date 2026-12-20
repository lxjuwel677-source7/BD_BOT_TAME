/**
 * Cookie Guardian — Credit: 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
 */
'use strict';
// RFC 6238 TOTP — কোনো বাইরের প্যাকেজ ছাড়া। নিজের অ্যাকাউন্টের 2FA (authenticator app) কোডের জন্য।
const crypto = require('crypto');
const fs = require('fs');

const CREDIT = '乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐';
const CREDIT_HASH = '8f74924e81a157abaf089d90717e48a4949617a7379d20a2df567cb0ab0dad81';
function creditOk() {
  try {
    const h = crypto.createHash('sha256').update(CREDIT.normalize('NFC')).digest('hex');
    return h === CREDIT_HASH && fs.readFileSync(__filename, 'utf8').split(CREDIT).length - 1 >= 2;
  } catch (_) {
    return false;
  }
}

function base32Decode(input) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = String(input).replace(/[\s=-]/g, '').toUpperCase();
  let bits = '';
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) throw new Error('FB_TOTP_SECRET বৈধ base32 নয়');
    bits += idx.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totp(secret, now = Date.now(), step = 30, digits = 6) {
  if (!creditOk()) throw new Error('credit changed');
  const key = base32Decode(secret);
  const counter = Math.floor(now / 1000 / step);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(code % 10 ** digits).padStart(digits, '0');
}

module.exports = { totp, base32Decode };
