// Shared login helpers for the Fire Deck. Files starting with _ are not pages of their own.
const crypto = require('crypto');
const BASE = 'app8OIeHsQbBY35iT';          // Fiery Nights & Tribal Temptations base
const TABLE = 'tblADbbdkGvPsSv96';         // Community Members
const DAYS = 30;                           // stay logged in this long
const API = `https://api.airtable.com/v0/${BASE}/${TABLE}`;
const HEAD = () => ({ Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' });

const secret = () => { const s = process.env.SESSION_SECRET; if (!s || s.length < 20) throw new Error('SESSION_SECRET missing'); return s; };
const sign = data => crypto.createHmac('sha256', secret()).update(data).digest('base64url');
const cookie = (req, name) => { const m = new RegExp('(?:^|;\\s*)' + name + '=([^;]+)').exec(req.headers.cookie || ''); return m ? m[1] : null; };

// Each phone gets its own random id the first time it logs in. Airtable only stores a scrambled version.
function phoneId(req) {
  let raw = cookie(req, 'fd_device'), fresh = false;
  if (!raw || !/^[\w-]{20,64}$/.test(raw)) { raw = crypto.randomBytes(24).toString('base64url'); fresh = true; }
  return { raw, fresh, hash: sign('device:' + raw).slice(0, 22) };
}
const deviceCookie = raw => `fd_device=${raw}; Path=/; Max-Age=${2 * 365 * 86400}; HttpOnly; Secure; SameSite=Lax`;

function makeCookie(id, dev) {
  const body = Buffer.from(JSON.stringify({ id, dev, exp: Date.now() + DAYS * 864e5 })).toString('base64url');
  return `fd_session=${body}.${sign(body)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}

function verify(req) {
  const v = cookie(req, 'fd_session');
  if (!v) return null;
  const [body, sig] = v.split('.');
  if (!body || !sig) return null;
  const good = sign(body);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { const d = JSON.parse(Buffer.from(body, 'base64url').toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}

// Find an active student, by record id (already logged in) or by phone + PIN (logging in).
async function lookup({ id, phone, pin }) {
  const esc = s => String(s).replace(/[\\"]/g, '');
  const formula = id
    ? `AND(RECORD_ID()="${esc(id)}", {Fire Deck Access})`
    : `AND({Fire Deck Access}, {Fire Deck PIN}="${esc(pin)}", RIGHT(REGEX_REPLACE({Phone Number}&"", "[^0-9]", ""), 10)="${esc(phone)}")`;
  const url = `${API}?maxRecords=1&fields%5B%5D=Name&fields%5B%5D=Fire%20Deck%20Phone%20ID&filterByFormula=${encodeURIComponent(formula)}`;
  const r = await fetch(url, { headers: HEAD() });
  if (!r.ok) throw new Error('Airtable ' + r.status);
  const rec = ((await r.json()).records || [])[0];
  return rec ? { id: rec.id, phone: (rec.fields['Fire Deck Phone ID'] || '').trim() } : null;
}

async function save(id, fields) {
  const r = await fetch(`${API}/${id}`, { method: 'PATCH', headers: HEAD(), body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error('Airtable save ' + r.status);
}

module.exports = { phoneId, deviceCookie, makeCookie, verify, lookup, save, cookie };
