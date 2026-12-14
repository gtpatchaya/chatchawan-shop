const CONDITIONS = {
  like_new: 'สภาพเหมือนใหม่',
  good: 'สภาพดี',
  fair: 'สภาพพอใช้',
  for_parts: 'ขายเป็นอะไหล่ / ซาก',
};

const STATUSES = {
  available: 'พร้อมขาย',
  reserved: 'ติดจอง',
  sold: 'ขายแล้ว',
};

const priceFormatter = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 });

function formatPrice(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 'สอบถามราคา';
  return `฿${priceFormatter.format(n)}`;
}

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function phoneHref(phone) {
  return `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;
}

function lineHref(lineId) {
  const id = String(lineId || '').trim();
  if (!id) return '';
  return id.startsWith('@')
    ? `https://line.me/R/ti/p/${encodeURIComponent(id)}`
    : `https://line.me/ti/p/~${encodeURIComponent(id)}`;
}

function slugify(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

// ร้านปลายทางของลิงก์ affiliate (ใช้แสดงป้าย "ซื้อที่ Shopee" ฯลฯ)
const PLATFORMS = [
  { key: 'shopee', name: 'Shopee', test: /shopee\.|shp\.ee/i },
  { key: 'lazada', name: 'Lazada', test: /lazada\.|lzd\./i },
  { key: 'tiktok', name: 'TikTok Shop', test: /tiktok\.|vt\.tiktok/i },
  { key: 'line', name: 'LINE Shopping', test: /shop\.line\.me/i },
];

function platformOf(url) {
  const u = String(url || '');
  if (!u) return null;
  return PLATFORMS.find((p) => p.test.test(u)) || { key: 'other', name: 'ร้านค้าออนไลน์' };
}

function discountPercent(product) {
  const o = Number(product.original_price);
  const p = Number(product.price);
  if (!o || !p || o <= p) return 0;
  return Math.round((1 - p / o) * 100);
}

// รหัสสั้นๆ ที่เปลี่ยนตามรูป ใช้ต่อท้ายลิงก์แชร์ (?v=) ให้ Facebook ดึงรูปใหม่เมื่อรูปเปลี่ยน
function shareVersion(value) {
  if (!value) return '';
  return require('crypto').createHash('sha1').update(String(value)).digest('hex').slice(0, 8);
}

// ยอดเข้าชมแบบย่อ เช่น 950, 1.2พัน, 15พัน, 1.3หมื่น ให้สั้นพอวางบนการ์ดมือถือ
function formatViews(n) {
  const v = Math.max(0, Number(n) || 0);
  if (v < 1000) return String(v);
  if (v < 10000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}พัน`;
  if (v < 100000) return `${(v / 10000).toFixed(1).replace(/\.0$/, '')}หมื่น`;
  if (v < 1000000) return `${(v / 100000).toFixed(1).replace(/\.0$/, '')}แสน`;
  return `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}ล้าน`;
}

module.exports = { CONDITIONS, STATUSES, formatPrice, formatDate, phoneHref, lineHref, slugify, shareVersion, platformOf, discountPercent, formatViews };
