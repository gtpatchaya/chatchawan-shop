// นับผู้เข้าชมเว็บไซต์ แสดงที่ footer
// นับ 1 ครั้งต่อคนต่อ 12 ชั่วโมง (อายุ cookie session) ไม่นับบอทและเจ้าของร้าน
// เก็บในตาราง settings: visits_total = ยอดรวม, visits_day = "YYYY-MM-DD:จำนวน" (วันตามเวลาไทย)
const db = require('./db');

const BOT_RE = /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-externalagent|embedly|preview|line-poker|whatsapp|telegram|discord|lighthouse|headless|curl|wget|python|axios|node-fetch/i;
const CACHE_MS = 60 * 1000;

let cache = { total: 0, today: 0, at: 0 };

function thaiDate() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function parse(rows) {
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const total = parseInt(map.visits_total, 10) || 0;
  const [day, n] = String(map.visits_day || '').split(':');
  const today = day === thaiDate() ? parseInt(n, 10) || 0 : 0;
  return { total, today };
}

async function read() {
  if (Date.now() - cache.at < CACHE_MS) return cache;
  try {
    cache = { ...parse(await db.getSettings()), at: Date.now() };
  } catch (err) {
    console.error('อ่านยอดผู้เข้าชมไม่สำเร็จ:', err.message);
  }
  return cache;
}

async function hit() {
  try {
    const cur = parse(await db.getSettings());
    const next = { total: cur.total + 1, today: cur.today + 1 };
    await db.saveSettings({ visits_total: next.total, visits_day: `${thaiDate()}:${next.today}` });
    cache = { ...next, at: Date.now() };
  } catch (err) {
    console.error('นับผู้เข้าชมไม่สำเร็จ:', err.message);
  }
}

// middleware: นับเฉพาะหน้าเว็บที่คนเปิดจริง แล้วใส่ยอดให้ footer ใช้
async function middleware(req, res, next) {
  const isPage = req.method === 'GET' && !req.path.startsWith('/admin') && !req.path.startsWith('/go/') && !/\.\w+$/.test(req.path);
  if (isPage) {
    const ua = req.get('user-agent') || '';
    const prefetch = req.get('purpose') === 'prefetch' || req.get('sec-purpose');
    const isOwner = req.session && req.session.isAdmin;
    if (!req.session.vc && !isOwner && !prefetch && ua && !BOT_RE.test(ua)) {
      req.session.vc = 1;
      await hit();
    }
    res.locals.visits = await read();
  }
  next();
}

module.exports = { middleware };
