const express = require('express');
const db = require('../lib/db');
const format = require('../lib/format');

const router = express.Router();
const PAGE_SIZE = 12;
const SORTS = ['newest', 'price_asc', 'price_desc'];
const KINDS = { affiliate: 'ของใหม่ราคาดี', own: 'อะไหล่มือสองในร้าน', deals: 'ดีลลดราคา' };

// อ่านตัวกรองจาก query string
async function readFilters(query) {
  const q = String(query.q || '').trim().slice(0, 80);
  const sort = SORTS.includes(query.sort) ? query.sort : 'newest';
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const category = query.category ? await db.getCategoryBySlug(String(query.category)) : null;
  const kind = Object.keys(KINDS).includes(query.kind) ? query.kind : '';
  return { q, sort, page, category, kind };
}

router.get('/', async (req, res, next) => {
  try {
    const [categories, featured, latest, dealsRaw, affiliate, own] = await Promise.all([
      db.listCategories(),
      db.listProducts({ featured: true, pageSize: 8 }),
      db.listProducts({ pageSize: PAGE_SIZE }),
      db.listProducts({ deals: true, pageSize: 24 }),
      db.listProducts({ kind: 'affiliate', pageSize: 8 }),
      db.listProducts({ kind: 'own', pageSize: 8 }),
    ]);
    // ดีลเด็ด = มีราคาของใหม่ให้เทียบและถูกกว่าจริง เรียงตามส่วนลดมากไปน้อย
    const deals = dealsRaw.items
      .filter((p) => format.discountPercent(p) > 0)
      .sort((a, b) => format.discountPercent(b) - format.discountPercent(a))
      .slice(0, 10);
    // รูปตอนแชร์หน้าแรก = รูปแชร์เฉพาะ > รูปหน้าปกร้าน > รูปสินค้าล่าสุด
    const shop = res.locals.shop;
    const firstProductImage = latest.items.map((p) => p.images && p.images[0]).find(Boolean);
    const ogImage = shop.shareImageUrl || shop.heroImageUrl || (firstProductImage && firstProductImage.url) || '';
    const shareUrl = ogImage
      ? `${res.locals.baseUrl}/?v=${format.shareVersion(ogImage)}`
      : res.locals.canonicalUrl;
    res.render('home', {
      title: null,
      ogImage,
      shareUrl,
      categories,
      featured: featured.items,
      latest,
      deals,
      affiliate: affiliate.items,
      own: own.items,
      jsonLd: localBusinessLd(res),
      filters: { q: '', sort: 'newest', category: null, kind: '' },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products', async (req, res, next) => {
  try {
    const filters = await readFilters(req.query);
    const [categories, result] = await Promise.all([
      db.listCategories(),
      db.listProducts({
        q: filters.q,
        sort: filters.sort,
        categoryId: filters.category && filters.category.id,
        kind: filters.kind === 'deals' ? '' : filters.kind,
        deals: filters.kind === 'deals',
        page: 1,
        pageSize: PAGE_SIZE,
      }),
    ]);
    const title = filters.q
      ? `ค้นหา "${filters.q}"`
      : filters.category
        ? filters.category.name
        : filters.kind
          ? KINDS[filters.kind]
          : 'สินค้าทั้งหมด';
    res.render('products', { title, categories, result, filters, KINDS });
  } catch (err) {
    next(err);
  }
});

// ใช้สำหรับเลื่อนโหลดสินค้าเพิ่มอัตโนมัติ (infinite scroll)
router.get('/api/products', async (req, res, next) => {
  try {
    const filters = await readFilters(req.query);
    const result = await db.listProducts({
      q: filters.q,
      sort: filters.sort,
      categoryId: filters.category && filters.category.id,
      kind: filters.kind === 'deals' ? '' : filters.kind,
      deals: filters.kind === 'deals',
      page: filters.page,
      pageSize: PAGE_SIZE,
    });
    res.render('partials/product-cards', { products: result.items }, (err, html) => {
      if (err) return next(err);
      res.json({ html, hasMore: result.hasMore, nextPage: filters.page + 1 });
    });
  } catch (err) {
    next(err);
  }
});

router.get('/product/:id', async (req, res, next) => {
  try {
    const product = await db.getProduct(req.params.id);
    if (!product) return next();
    const related = await db.listProducts({
      categoryId: product.category_id,
      excludeId: product.id,
      pageSize: 8,
    });

    const priceText = product.price > 0 ? format.formatPrice(product.price) : 'ติดต่อสอบถามราคา';
    const ogTitle = `${product.title} (${priceText}) | ${res.locals.shop.name}`;
    const cover = product.images && product.images[0];
    const ogImage = (cover && cover.url) || '';
    // Facebook จำภาพตัวอย่างของแต่ละลิงก์ไว้นาน จึงใส่ ?v=<รหัสรูปปก> ให้ลิงก์แชร์เปลี่ยนตามรูปปก
    // เมื่อเปลี่ยนรูปปก Facebook จะเห็นเป็นลิงก์ใหม่และดึงรูปใหม่ทันที
    const shareUrl = cover
      ? `${res.locals.canonicalUrl}?v=${format.shareVersion(cover.id)}`
      : res.locals.canonicalUrl;
    const metaDescription = `${product.title} ราคา ${priceText} ${product.compatible ? 'ใช้กับ ' + product.compatible : ''} สภาพ ${format.CONDITIONS[product.condition] || 'มือสอง'} - ร้าน ${res.locals.shop.name} ${res.locals.shop.tagline || ''}`.trim();

    res.render('product', {
      title: product.title,
      ogTitle,
      metaDescription,
      ogImage,
      shareUrl,
      ogType: 'product',
      productPrice: product.price,
      product,
      related: related.items,
      jsonLd: productLd(res, product, ogImage),
    });
  } catch (err) {
    next(err);
  }
});

// ปุ่ม "ซื้อเลย" วิ่งผ่านหน้านี้เพื่อนับคลิก แล้วส่งต่อไปยัง Shopee/Lazada ฯลฯ
router.get('/go/:id', async (req, res, next) => {
  try {
    const product = await db.getProduct(req.params.id);
    if (!product || !/^https?:\/\//i.test(product.affiliate_url)) return next();
    res.set('Cache-Control', 'no-store');
    res.redirect(302, product.affiliate_url);
    // นับหลังส่ง redirect แล้ว ลูกค้าไม่ต้องรอ
    db.countClick(product.id);
  } catch (err) {
    next(err);
  }
});

router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(
    ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /go/', `Sitemap: ${res.locals.baseUrl}/sitemap.xml`, ''].join('\n'),
  );
});

router.get('/sitemap.xml', async (req, res, next) => {
  try {
    const base = res.locals.baseUrl;
    const [categories, products] = await Promise.all([db.listCategories(), db.listProductIdsForSitemap()]);
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const urls = [
      { loc: `${base}/`, priority: '1.0' },
      { loc: `${base}/products`, priority: '0.8' },
      ...Object.keys(KINDS).map((k) => ({ loc: `${base}/products?kind=${k}`, priority: '0.6' })),
      ...categories.map((c) => ({ loc: `${base}/products?category=${encodeURIComponent(c.slug)}`, priority: '0.6' })),
      ...products.map((p) => ({ loc: `${base}/product/${p.id}`, lastmod: p.updated_at, priority: '0.7' })),
    ];
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls
        .map(
          (u) =>
            `<url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}<priority>${u.priority}</priority></url>`,
        )
        .join('\n') +
      '\n</urlset>';
    res.set('Cache-Control', 'public, max-age=3600').type('application/xml').send(xml);
  } catch (err) {
    next(err);
  }
});

/* ---------------- ข้อมูลโครงสร้างสำหรับ Google (JSON-LD) ---------------- */

function localBusinessLd(res) {
  const shop = res.locals.shop;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'AutoPartsStore',
    name: shop.name,
    description: shop.tagline,
    url: res.locals.baseUrl,
    image: shop.heroImageUrl || undefined,
    telephone: shop.phone || undefined,
    address: shop.address ? { '@type': 'PostalAddress', streetAddress: shop.address, addressCountry: 'TH' } : undefined,
    hasMap: shop.mapUrl || undefined,
    openingHours: shop.openHours || undefined,
    sameAs: [shop.facebookUrl].filter(Boolean),
  };
  return ld;
}

function productLd(res, product, image) {
  const platform = format.platformOf(product.affiliate_url);
  const availability = {
    available: 'https://schema.org/InStock',
    reserved: 'https://schema.org/LimitedAvailability',
    sold: 'https://schema.org/SoldOut',
  }[product.status];
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    image: image || undefined,
    description: product.description || undefined,
    sku: product.part_number || product.id.slice(0, 8).toUpperCase(),
    brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
    itemCondition: platform ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition',
    offers:
      product.price > 0
        ? {
            '@type': 'Offer',
            url: `${res.locals.baseUrl}/product/${product.id}`,
            priceCurrency: 'THB',
            price: Number(product.price),
            availability,
            seller: { '@type': 'Organization', name: platform ? platform.name : res.locals.shop.name },
          }
        : undefined,
  };
}

module.exports = router;
