const express = require('express');
const multer = require('multer');
const db = require('../lib/db');
const auth = require('../lib/auth');
const settings = require('../lib/settings');
const facebook = require('../lib/facebook');
const areas = require('../lib/areas');
const { CONDITIONS, STATUSES, slugify, shareVersion } = require('../lib/format');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 12 },
  fileFilter(req, file, cb) {
    cb(null, /^image\/(jpeg|png|webp|gif|heic|heif|avif)$/.test(file.mimetype));
  },
});

router.use(auth.sameOrigin);
router.use((req, res, next) => {
  res.locals.CONDITIONS = CONDITIONS;
  res.locals.STATUSES = STATUSES;
  next();
});

function flash(req, type, text) {
  req.session.flash = { type, text };
}

// ให้ Facebook ดึงรูปปกใหม่ของหน้าสินค้า ทั้งลิงก์ปกติและลิงก์แชร์ (?v=) ของรูปปกปัจจุบัน
async function refreshProductShare(res, productId) {
  const product = await db.getProduct(productId, { admin: true });
  if (!product) return;
  const url = `${res.locals.baseUrl}/product/${product.id}`;
  const cover = product.images[0];
  await facebook.rescrape([url, cover && `${url}?v=${shareVersion(cover.id)}`]);
}

// ให้ Facebook ดึงรูปแชร์ใหม่สำหรับหน้าแรก (ใช้รูปแชร์ก่อน ถ้าไม่มีค่อยใช้รูปหน้าปก)
async function refreshHomeShare(res) {
  const base = res.locals.baseUrl;
  const s = settings.get();
  const img = s.shareImageUrl || s.heroImageUrl;
  await facebook.rescrape([`${base}/`, img && `${base}/?v=${shareVersion(img)}`]);
}

function safeNext(value) {
  const next = String(value || '');
  return next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin';
}

/* ---------------- เข้าสู่ระบบ ---------------- */

router.get('/login', (req, res) => {
  if (req.session.isAdmin) return res.redirect('/admin');
  res.render('admin/login', { title: 'เข้าสู่ระบบหลังบ้าน', next: safeNext(req.query.next), error: null });
});

router.post('/login', (req, res) => {
  const ip = req.ip;
  const next = safeNext(req.body.next);
  if (auth.isLocked(ip)) {
    return res.status(429).render('admin/login', {
      title: 'เข้าสู่ระบบหลังบ้าน',
      next,
      error: 'ลองผิดหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่',
    });
  }
  if (!auth.checkPassword(req.body.password || '')) {
    auth.recordFailure(ip);
    return res.status(401).render('admin/login', {
      title: 'เข้าสู่ระบบหลังบ้าน',
      next,
      error: 'รหัสผ่านไม่ถูกต้อง',
    });
  }
  auth.clearFailures(ip);
  req.session.isAdmin = true;
  res.redirect(next);
});

router.post('/logout', (req, res) => {
  req.session = null;
  res.redirect('/admin/login');
});

router.use(auth.requireAdmin);

/* ---------------- รายการสินค้า ---------------- */

router.get('/', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = Object.keys(STATUSES).includes(req.query.status) ? req.query.status : '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const [result, counts] = await Promise.all([
      db.listProducts({ admin: true, q, status, page, pageSize: 30 }),
      db.countProducts(),
    ]);
    res.render('admin/products', { title: 'จัดการสินค้า', result, counts, q, status, page });
  } catch (err) {
    next(err);
  }
});

/* ---------------- เพิ่ม / แก้ไขสินค้า ---------------- */

function readProductForm(body) {
  const toNumber = (v) => {
    const n = parseFloat(String(v || '').replace(/,/g, ''));
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  // รับเฉพาะลิงก์ http/https เท่านั้น (กันใส่ค่าแปลกปลอม / javascript:)
  const toUrl = (v) => {
    const s = String(v || '').trim().slice(0, 1000);
    return /^https?:\/\//i.test(s) ? s : '';
  };
  return {
    title: String(body.title || '').trim().slice(0, 200),
    description: String(body.description || '').trim().slice(0, 5000),
    price: toNumber(body.price) || 0,
    original_price: toNumber(body.original_price),
    category_id: body.category_id || null,
    brand: String(body.brand || '').trim().slice(0, 100),
    compatible: String(body.compatible || '').trim().slice(0, 300),
    part_number: String(body.part_number || '').trim().slice(0, 100),
    affiliate_url: toUrl(body.affiliate_url),
    condition: Object.keys(CONDITIONS).includes(body.condition) ? body.condition : 'good',
    quantity: Math.max(0, parseInt(body.quantity, 10) || 0),
    status: Object.keys(STATUSES).includes(body.status) ? body.status : 'available',
    is_featured: body.is_featured === 'on',
    is_published: body.is_published === 'on',
  };
}

router.get('/products/new', async (req, res, next) => {
  try {
    res.render('admin/product-form', {
      title: 'เพิ่มสินค้าใหม่',
      product: {
        condition: 'good',
        status: 'available',
        quantity: 1,
        is_published: true,
        images: [],
      },
      categories: await db.listCategories(),
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products', upload.array('images', 12), async (req, res, next) => {
  const fields = readProductForm(req.body);
  try {
    if (!fields.title) {
      return res.status(400).render('admin/product-form', {
        title: 'เพิ่มสินค้าใหม่',
        product: { ...fields, images: [] },
        categories: await db.listCategories(),
        error: 'กรุณาใส่ชื่อสินค้า',
      });
    }
    const { id } = await db.createProduct(fields);
    await db.addImages(id, req.files);
    flash(req, 'success', 'เพิ่มสินค้าเรียบร้อยแล้ว');
    res.redirect(`/admin/products/${id}/edit`);
  } catch (err) {
    next(err);
  }
});

router.get('/products/:id/edit', async (req, res, next) => {
  try {
    const product = await db.getProduct(req.params.id, { admin: true });
    if (!product) return next();
    res.render('admin/product-form', {
      title: `แก้ไข: ${product.title}`,
      product,
      categories: await db.listCategories(),
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id', upload.array('images', 12), async (req, res, next) => {
  try {
    const product = await db.getProduct(req.params.id, { admin: true });
    if (!product) return next();
    const fields = readProductForm(req.body);
    if (!fields.title) {
      return res.status(400).render('admin/product-form', {
        title: `แก้ไข: ${product.title}`,
        product: { ...product, ...fields },
        categories: await db.listCategories(),
        error: 'กรุณาใส่ชื่อสินค้า',
      });
    }
    await db.updateProduct(product.id, fields);
    await db.addImages(product.id, req.files);
    await refreshProductShare(res, product.id);
    flash(req, 'success', 'บันทึกการแก้ไขแล้ว');
    res.redirect(`/admin/products/${product.id}/edit`);
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/status', async (req, res, next) => {
  try {
    const status = Object.keys(STATUSES).includes(req.body.status) ? req.body.status : null;
    if (status) {
      await db.updateProduct(req.params.id, { status });
      flash(req, 'success', `เปลี่ยนสถานะเป็น "${STATUSES[status]}" แล้ว`);
    }
    res.redirect(safeNext(req.body.back));
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/delete', async (req, res, next) => {
  try {
    await db.deleteProduct(req.params.id);
    flash(req, 'success', 'ลบสินค้าแล้ว');
    res.redirect('/admin');
  } catch (err) {
    next(err);
  }
});

/* ---------------- รูปภาพ ---------------- */

router.post('/images/:id/delete', async (req, res, next) => {
  try {
    const image = await db.deleteImage(req.params.id);
    if (image) await refreshProductShare(res, image.product_id);
    flash(req, 'success', 'ลบรูปแล้ว');
    res.redirect(image ? `/admin/products/${image.product_id}/edit` : '/admin');
  } catch (err) {
    next(err);
  }
});

router.post('/images/:id/cover', async (req, res, next) => {
  try {
    const image = await db.setCoverImage(req.params.id);
    if (image) await refreshProductShare(res, image.product_id);
    flash(req, 'success', 'ตั้งเป็นรูปหน้าปกแล้ว');
    res.redirect(image ? `/admin/products/${image.product_id}/edit` : '/admin');
  } catch (err) {
    next(err);
  }
});

/* ---------------- ตั้งค่าร้าน ---------------- */

router.get('/settings', (req, res) => {
  res.render('admin/settings', { title: 'ตั้งค่าร้าน', shopSettings: settings.get(), provinces: areas.PROVINCES });
});

const settingsUpload = upload.fields([
  { name: 'hero_image', maxCount: 1 },
  { name: 'share_image', maxCount: 1 },
]);

router.post('/settings', settingsUpload, async (req, res, next) => {
  try {
    const b = req.body;
    const heroFile = req.files && req.files.hero_image && req.files.hero_image[0];
    const shareFile = req.files && req.files.share_image && req.files.share_image[0];
    const str = (v, max) => String(v || '').trim().slice(0, max);
    // อัปเดตเฉพาะฟิลด์ที่ฟอร์มส่งมาจริง (ฟอร์มอัปโหลดรูปจะไม่มีฟิลด์ข้อความ จึงไม่ถูกล้าง)
    const TEXT = [
      ['name', 'shop_name', 120],
      ['tagline', 'shop_tagline', 200],
      ['phone', 'shop_phone', 40],
      ['line_id', 'shop_line_id', 80],
      ['facebook_url', 'shop_facebook_url', 300],
      ['address', 'shop_address', 400],
      ['map_url', 'shop_map_url', 500],
      ['open_hours', 'shop_open_hours', 120],
      ['province', 'shop_province', 40],
      ['ship_note', 'shop_ship_note', 300],
      ['fb_feed_url', 'fb_feed_url', 300],
      ['fb_posts', 'fb_posts', 8000],
      ['mechanics', 'mechanics', 12000],
    ];
    const entries = {};
    for (const [field, key, max] of TEXT) {
      if (b[field] !== undefined) entries[key] = str(b[field], max);
    }
    if (entries.shop_province !== undefined && !areas.get(entries.shop_province)) entries.shop_province = '';

    const current = settings.get();
    if (heroFile) {
      const img = await db.uploadImage(heroFile, { folder: 'settings', width: 1920 });
      entries.hero_image_url = img.url;
      entries.hero_image_path = img.path;
      if (current.heroImagePath) await db.removeStoredImage(current.heroImagePath);
    }
    if (shareFile) {
      // วางรูปทั้งใบลงกรอบ 1200x630 ให้พอดีการ์ดแชร์ Facebook/LINE โดยไม่ครอปขาด เติมพื้นหลังขาวในส่วนที่เหลือ
      const img = await db.uploadImage(shareFile, { folder: 'settings', width: 1200, height: 630, fit: 'contain', enlarge: true, background: '#ffffff' });
      entries.share_image_url = img.url;
      entries.share_image_path = img.path;
      if (current.shareImagePath) await db.removeStoredImage(current.shareImagePath);
    }

    await db.saveSettings(entries);
    await settings.load();
    if (heroFile || shareFile) await refreshHomeShare(res);
    let msg = 'บันทึกการตั้งค่าร้านแล้ว';
    if (shareFile) msg = 'บันทึกรูปแชร์แล้ว';
    else if (heroFile) msg = 'บันทึกรูปพื้นหลังแล้ว';
    flash(req, 'success', msg);
    res.redirect('/admin/settings');
  } catch (err) {
    next(err);
  }
});

router.post('/settings/hero/delete', async (req, res, next) => {
  try {
    const current = settings.get();
    if (current.heroImagePath) await db.removeStoredImage(current.heroImagePath);
    await db.saveSettings({ hero_image_url: '', hero_image_path: '' });
    await settings.load();
    await refreshHomeShare(res);
    flash(req, 'success', 'ลบรูปพื้นหลังแล้ว');
    res.redirect('/admin/settings');
  } catch (err) {
    next(err);
  }
});

router.post('/settings/share/delete', async (req, res, next) => {
  try {
    const current = settings.get();
    if (current.shareImagePath) await db.removeStoredImage(current.shareImagePath);
    await db.saveSettings({ share_image_url: '', share_image_path: '' });
    await settings.load();
    await refreshHomeShare(res);
    flash(req, 'success', 'ลบรูปแชร์แล้ว');
    res.redirect('/admin/settings');
  } catch (err) {
    next(err);
  }
});

/* ---------------- หมวดหมู่ ---------------- */

function readCategoryForm(body) {
  const name = String(body.name || '').trim().slice(0, 100);
  return {
    name,
    slug: slugify(body.slug || name) || `cat-${Date.now()}`,
    sort_order: parseInt(body.sort_order, 10) || 0,
  };
}

router.get('/categories', async (req, res, next) => {
  try {
    res.render('admin/categories', { title: 'หมวดหมู่สินค้า', categories: await db.listCategories() });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const fields = readCategoryForm(req.body);
    if (fields.name) {
      await db.createCategory(fields);
      flash(req, 'success', 'เพิ่มหมวดหมู่แล้ว');
    }
    res.redirect('/admin/categories');
  } catch (err) {
    next(err);
  }
});

router.post('/categories/:id', async (req, res, next) => {
  try {
    const fields = readCategoryForm(req.body);
    if (fields.name) {
      await db.updateCategory(req.params.id, fields);
      flash(req, 'success', 'บันทึกหมวดหมู่แล้ว');
    }
    res.redirect('/admin/categories');
  } catch (err) {
    next(err);
  }
});

router.post('/categories/:id/delete', async (req, res, next) => {
  try {
    await db.deleteCategory(req.params.id);
    flash(req, 'success', 'ลบหมวดหมู่แล้ว (สินค้าในหมวดนี้จะไม่มีหมวดหมู่)');
    res.redirect('/admin/categories');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
