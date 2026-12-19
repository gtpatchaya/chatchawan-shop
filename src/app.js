const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieSession = require('cookie-session');
const config = require('./config');
const format = require('./lib/format');
const settings = require('./lib/settings');
const { icon } = require('./lib/icons');
const areas = require('./lib/areas');

const app = express();
const root = path.join(__dirname, '..');

app.set('view engine', 'ejs');
app.set('views', path.join(root, 'views'));
app.set('trust proxy', 1);
app.disable('x-powered-by');

// เปลี่ยนทุกครั้งที่ deploy ใหม่ ให้เบราว์เซอร์โหลด CSS/JS ตัวใหม่แทนตัวที่ cache ไว้ 7 วัน
const assetVersion = (process.env.VERCEL_GIT_COMMIT_SHA || Date.now().toString(36)).slice(0, 8);

const supabaseOrigin = config.supabase.url ? new URL(config.supabase.url).origin : '';

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', supabaseOrigin].filter(Boolean),
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        scriptSrc: ["'self'"],
        frameSrc: ['https://www.facebook.com', 'https://www.google.com', 'https://maps.google.com'],
        formAction: ["'self'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
    // no-referrer (ค่าเริ่มต้น) ทำให้เบราว์เซอร์ส่ง Origin: null ตอนส่งฟอร์ม ซึ่งจะไม่ผ่านการตรวจ same-origin ของหลังบ้าน
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
);

app.use(express.static(path.join(root, 'public'), { maxAge: config.isProd ? '7d' : 0 }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

if (!config.admin.sessionSecret && config.isProd) {
  throw new Error('กรุณาตั้งค่า SESSION_SECRET ในไฟล์ .env');
}

app.use(
  cookieSession({
    name: 'ccg_session',
    secret: config.admin.sessionSecret || 'dev-only-secret',
    httpOnly: true,
    sameSite: 'strict',
    secure: config.isProd,
    maxAge: 1000 * 60 * 60 * 12,
  }),
);

// ค่าที่ทุกหน้าใช้ร่วมกัน
app.use(async (req, res, next) => {
  await settings.ensureLoaded();
  const host = req.get('host') || 'chatchawanshop.com';
  const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
  const baseUrl = `${proto}://${host}`;

  res.locals.shop = settings.get();
  res.locals.areas = areas;
  res.locals.fmt = format;
  res.locals.icon = icon;
  res.locals.assetVersion = assetVersion;
  res.locals.currentPath = req.path;
  res.locals.baseUrl = baseUrl;
  res.locals.canonicalUrl = `${baseUrl}${req.originalUrl.split('?')[0]}`;
  // หน้าที่ลูกค้ากดปุ่มซื้อ ใช้เป็น Sub_id ของ Shopee Affiliate (ดูในรายงานว่าหน้าไหนขายได้)
  const seg = req.path.split('/').filter(Boolean);
  res.locals.goSrc = !seg.length ? 'home' : seg[0] === 'accessories' ? `acc${seg[1] || ''}` : seg[0] === 'products' ? 'list' : seg[0];
  res.locals.goSrc = res.locals.goSrc.replace(/[^a-z0-9]/gi, '').slice(0, 20);
  res.locals.isAdmin = Boolean(req.session && req.session.isAdmin);
  res.locals.flash = req.session.flash || null;
  if (req.session.flash) req.session.flash = null;
  next();
});

app.use(require('./lib/visits').middleware);

app.use('/admin', require('./routes/admin'));
app.use('/', require('./routes/public'));

app.use((req, res) => {
  res.status(404).render('error', { title: 'ไม่พบหน้าที่ต้องการ', code: 404, message: 'หน้าที่คุณค้นหาอาจถูกลบหรือย้ายไปแล้ว' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  const message =
    err.code === 'LIMIT_FILE_SIZE'
      ? 'ไฟล์รูปใหญ่เกินไป กรุณาลองอัปโหลดทีละน้อยรูป'
      : config.isProd
        ? 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง'
        : err.message;
  res.status(err.status || 500).render('error', { title: 'เกิดข้อผิดพลาด', code: err.status || 500, message });
});

module.exports = app;
