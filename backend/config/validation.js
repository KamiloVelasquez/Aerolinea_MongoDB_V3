const emailKey = value => value.trim().toLowerCase();
function id(value) { const n = Number(value); return /^\d+$/.test(String(value)) && Number.isSafeInteger(n) && n > 0 ? n : null; }
function price(value) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(String(value))) return null;
  const [a, b = ''] = String(value).split('.');
  return `${Number(a)}.${b.padEnd(2, '0')}`;
}
module.exports = { emailKey, id, price };
