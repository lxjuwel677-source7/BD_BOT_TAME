// Credit : 乛 M𝆠፝֟R ཐི༏ཋྀ JU𝆠፝֟W𝆠፝֟ELꜛཐི༏ཋྀ࿐
// পারমিশন গেট: hasPermssion 2 বা 3 (অ্যাডমিন/ডেভেলপার) কমান্ডের reply/reaction
// শুধু config.json-এর ADMINBOT / DEVELOPER-এর লোকেরাই চালাতে পারবে।
module.exports = function allowed(cmd, senderID) {
  const c = (cmd && cmd.config) || {};
  const need = Number(c.hasPermssion !== undefined ? c.hasPermssion : c.hasPermission !== undefined ? c.hasPermission : c.permission) || 0;
  if (need < 2) return true;
  const id = String(senderID);
  const cfg = global.config || {};
  const admins = (cfg.ADMINBOT || []).map(String);
  const devs = (cfg.DEVELOPER || []).map(String);
  if (need === 2) return admins.includes(id) || devs.includes(id) || !!(global.isDeveloper && global.isDeveloper(id));
  return devs.includes(id) || !!(global.isDeveloper && global.isDeveloper(id));
};
