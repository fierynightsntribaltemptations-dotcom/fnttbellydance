// Fire Deck login: phone number + PIN, checked against Airtable (Community Members).
// A PIN works on ONE phone only: the first phone that logs in with it.
const { phoneId, deviceCookie, makeCookie, lookup, save } = require('./_auth');

const readBody = req => new Promise(ok => { let d = ''; req.on('data', c => { d += c; if (d.length > 2000) req.destroy(); }); req.on('end', () => ok(d)); });
const back = (res, code, extra = []) => { res.statusCode = 303; if (extra.length) res.setHeader('Set-Cookie', extra); res.setHeader('Location', '/fire-deck-login.html?e=' + code); res.end(); };
const today = () => new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' });

module.exports = async (req, res) => {
  if (req.method !== 'POST') return back(res, 'x');
  const f = new URLSearchParams(await readBody(req));
  let phone = (f.get('phone') || '').replace(/\D/g, '');
  if (phone.length === 11 && phone[0] === '1') phone = phone.slice(1);   // drop the US 1
  const pin = (f.get('pin') || '').replace(/\D/g, '');
  if (phone.length !== 10 || pin.length < 4 || pin.length > 8) return back(res, 'f');

  const dev = phoneId(req);
  const keep = dev.fresh ? [deviceCookie(dev.raw)] : [];
  let rec;
  try { rec = await lookup({ phone, pin }); } catch (e) { return back(res, 's', keep); }
  if (!rec) { await new Promise(r => setTimeout(r, 1200)); return back(res, 'n', keep); }   // slow down guessing

  try {
    if (!rec.phone) await save(rec.id, { 'Fire Deck Phone ID': dev.hash, 'Fire Deck Alert': '' });   // first phone: remember it
    else if (rec.phone !== dev.hash) {                                                                 // a different phone
      await save(rec.id, { 'Fire Deck Alert': 'Another phone tried this PIN on ' + today() });
      return back(res, 'd', keep);
    }
  } catch (e) { return back(res, 's', keep); }

  res.statusCode = 303;
  res.setHeader('Set-Cookie', [...keep, makeCookie(rec.id, dev.hash)]);
  res.setHeader('Location', '/api/deck');
  res.end();
};
