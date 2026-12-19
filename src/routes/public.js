const express = require('express');
const db = require('../lib/db');
const format = require('../lib/format');
const areas = require('../lib/areas');
const guides = require('../lib/guides');
const accessories = require('../lib/accessories');
const articles = require('../lib/articles');
const fbgroups = require('../lib/fbgroups');

const router = express.Router();
const PAGE_SIZE = 12;
const SORTS = ['newest', 'price_asc', 'price_desc'];
// บอทค้นหา/บอทดึงตัวอย่างลิงก์ (Google, Facebook, LINE ฯลฯ) ไม่นับเป็นยอดเข้าชม
const BOT_RE = /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-externalagent|embedly|preview|line-poker|whatsapp|telegram|discord|lighthouse|headless|curl|wget|python|axios|node-fetch/i;

// นับยอดเข้าชม 1 ครั้งต่อคนต่อสินค้า (จำไว้ใน cookie ของ session) ไม่นับบอทและเจ้าของร้าน
function shouldCountView(req, productId) {
  if (req.method !== 'GET' || isAdminRequest(req)) return false;
  if (BOT_RE.test(req.get('user-agent') || '')) return false;
  if (req.get('purpose') === 'prefetch' || req.get('sec-purpose')) return false;
  const key = productId.slice(0, 8);
  const seen = Array.isArray(req.session.pv) ? req.session.pv : [];
  if (seen.includes(key)) return false;
  req.session.pv = [...seen, key].slice(-40);
  return true;
}

function isAdminRequest(req) {
  return Boolean(req.session && req.session.isAdmin);
}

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

// แถวของแต่งกระบะบนหน้าแรก เรียงตามลำดับที่แสดง
const MODELS = [
  { key: 'dmax', slug: 'dmax-accessories', name: 'D-Max', brand: 'ISUZU', href: '/accessories/dmax' },
  { key: 'revo', slug: 'revo-accessories', name: 'Revo', brand: 'TOYOTA', href: '/accessories/revo' },
  { key: 'ranger', slug: 'ranger-accessories', name: 'Ford Ranger', brand: 'FORD', href: '/accessories/ford-ranger' },
  {
    key: 'ev', slug: 'ev-accessories', name: 'รถไฟฟ้า EV', brand: 'EV ขายดี TOP 5', href: '/accessories/ev',
    sub: 'Geely EX2 · MG S5 · Jaecoo 5 · BYD Atto 3 · BYD Dolphin รุ่นขายดีปี 2026',
    chips: [['Geely EX2', 'Geely EX2'], ['MG S5', 'MG S5'], ['Jaecoo 5', 'Jaecoo'], ['BYD Atto 3', 'Atto 3'], ['BYD Dolphin', 'Dolphin']],
  },
];

router.get('/', async (req, res, next) => {
  try {
    const [categories, featured, latest, dealsRaw, affiliate, own, everything] = await Promise.all([
      db.listCategories(),
      db.listProducts({ featured: true, pageSize: 8 }),
      db.listProducts({ pageSize: PAGE_SIZE }),
      db.listProducts({ deals: true, pageSize: 24 }),
      db.listProducts({ kind: 'affiliate', pageSize: 8 }),
      db.listProducts({ kind: 'own', pageSize: 8 }),
      db.listProducts({ pageSize: 500 }),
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
    const near = areas.nearbyNames(shop);
    res.render('home', {
      title: null,
      fullTitle: `${shop.name} อะไหล่รถยนต์มือสอง ${areas.home(shop).name} ส่งทั่วอีสาน`,
      metaDescription: `${shop.name} ${shop.tagline} ร้านอะไหล่รถยนต์มือสองและของใหม่ราคาดี ${areas.home(shop).name} บริการลูกค้าทั่วภาคอีสาน ${near} และทุกจังหวัด สอบถามรุ่นรถได้ทาง LINE`,
      ogImage,
      shareUrl,
      categories,
      featured: featured.items,
      latest,
      deals,
      affiliate: affiliate.items,
      own: own.items,
      guides: guides.buildAll(everything.items),
      modelSections: MODELS.map((m) => ({
        ...m,
        groups: fbgroups.forKey(m.key),
        products: everything.items.filter((p) => p.category && p.category.slug === m.slug).slice(0, 12),
      })).filter((m) => m.products.length),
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

    // นับยอดเข้าชม (ไม่รอผล ลูกค้าไม่ต้องรอ) แล้วโชว์ตัวเลขที่รวมการเข้าชมครั้งนี้แล้ว
    if (shouldCountView(req, product.id)) {
      db.countView(product.id);
      product.view_count = (Number(product.view_count) || 0) + 1;
    }

    const priceText = product.price > 0 ? format.formatPrice(product.price) : 'ติดต่อสอบถามราคา';
    const ogTitle = `${product.title} (${priceText}) | ${res.locals.shop.name}`;
    const cover = product.images && product.images[0];
    const ogImage = (cover && cover.url) || '';
    // Facebook จำภาพตัวอย่างของแต่ละลิงก์ไว้นาน จึงใส่ ?v=<รหัสรูปปก> ให้ลิงก์แชร์เปลี่ยนตามรูปปก
    // เมื่อเปลี่ยนรูปปก Facebook จะเห็นเป็นลิงก์ใหม่และดึงรูปใหม่ทันที
    const shareUrl = cover
      ? `${res.locals.canonicalUrl}?v=${format.shareVersion(cover.id)}`
      : res.locals.canonicalUrl;
    const metaDescription = `${product.title} ราคา ${priceText} ${product.compatible ? 'ใช้กับ ' + product.compatible : ''} สภาพ ${format.CONDITIONS[product.condition] || 'มือสอง'} - ร้าน ${res.locals.shop.name} ${areas.home(res.locals.shop).name} ส่งทั่วภาคอีสาน`.trim();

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
      accessoryHref: product.category && (accessories.bySlugOfCategory(product.category.slug) || {}).href,
      jsonLd: productLd(res, product, ogImage),
    });
  } catch (err) {
    next(err);
  }
});

// ปุ่ม "ซื้อเลย" วิ่งผ่านหน้านี้เพื่อนับคลิก แล้วส่งต่อไปยัง Shopee/Lazada ฯลฯ
// Sub_id ของ Shopee: web-<หมวด>-<หน้าที่กด> เช่น web-dmax-home, web-ev-accev
// ลิงก์สั้น s.shopee.co.th รับ ?sub_id= แล้วส่งต่อเป็น utm_content ในรายงาน Affiliate
function withSubId(product, src) {
  const url = product.affiliate_url;
  if (!/^https:\/\/s\.shopee\.co\.th\//i.test(url) || /[?&]sub_id=/.test(url)) return url;
  const clean = (s) => String(s || '').replace(/[^a-z0-9]/gi, '').slice(0, 20);
  const cat = clean(((product.category && product.category.slug) || 'other').split('-')[0]);
  return `${url}${url.includes('?') ? '&' : '?'}sub_id=${['web', cat, clean(src) || 'direct'].join('-')}`;
}

router.get('/go/:id', async (req, res, next) => {
  try {
    const product = await db.getProduct(req.params.id);
    if (!product || !/^https?:\/\//i.test(product.affiliate_url)) return next();
    res.set('Cache-Control', 'no-store');
    res.redirect(302, withSubId(product, req.query.src));
    // นับหลังส่ง redirect แล้ว ลูกค้าไม่ต้องรอ
    db.countClick(product.id);
  } catch (err) {
    next(err);
  }
});

// หน้าพื้นที่ให้บริการ: รวมทุกจังหวัดในภาคอีสาน
router.get('/area', async (req, res, next) => {
  try {
    const shop = res.locals.shop;
    const homeProvince = areas.home(shop);
    res.render('areas', {
      title: 'พื้นที่ให้บริการ ทั่วภาคอีสาน',
      metaDescription: `${shop.name} ร้านอะไหล่รถยนต์มือสอง ${homeProvince.name} ให้บริการลูกค้าทั่วภาคอีสาน ${areas.nearbyNames(shop, 6)} และอีก ${areas.PROVINCES.length - 6} จังหวัด ${shop.shipNote || ''}`.trim(),
      homeProvince,
      jsonLd: localBusinessLd(res),
    });
  } catch (err) {
    next(err);
  }
});

// หน้ารายจังหวัด: ให้ Google จับคู่คำค้นแบบ "อะไหล่มือสอง <จังหวัด>" กับร้านได้
router.get('/area/:slug', async (req, res, next) => {
  try {
    const province = areas.get(req.params.slug);
    if (!province) return next();
    const shop = res.locals.shop;
    const homeProvince = areas.home(shop);
    const isHome = province.slug === homeProvince.slug;
    const [latest, dealsRaw] = await Promise.all([
      db.listProducts({ pageSize: PAGE_SIZE }),
      db.listProducts({ deals: true, pageSize: 24 }),
    ]);
    const deals = dealsRaw.items
      .filter((p) => format.discountPercent(p) > 0)
      .sort((a, b) => format.discountPercent(b) - format.discountPercent(a))
      .slice(0, 10);
    const name = areas.displayName(province);
    const title = isHome
      ? `อะไหล่รถยนต์มือสอง ${name} ร้านเชียงกงใกล้คุณ`
      : `อะไหล่รถยนต์มือสอง ส่งถึง ${name}`;
    const metaDescription = isHome
      ? `${shop.name} ร้านอะไหล่รถยนต์มือสองใน ${province.name} มีหน้าร้านจริง เลือกดูสินค้าพร้อมราคาบนเว็บ มารับเองที่ร้านหรือสั่งส่งได้ ${province.districts.slice(0, 6).join(' ')}`
      : `หาอะไหล่รถยนต์มือสองใน ${province.name}? ${shop.name} (${homeProvince.name}) จัดส่งถึง ${province.districts.slice(0, 5).join(' ')} และทุกอำเภอ ดูรูปของจริงและราคาบนเว็บ สอบถามรุ่นรถทาง LINE`;
    const ld = localBusinessLd(res);
    res.render('area', {
      title,
      metaDescription,
      ogImage: shop.shareImageUrl || shop.heroImageUrl || '',
      province,
      homeProvince,
      isHome,
      latest,
      deals,
      others: areas.PROVINCES.filter((p) => p.slug !== province.slug),
      jsonLd: [
        ld,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'หน้าแรก', item: `${res.locals.baseUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'พื้นที่ให้บริการ', item: `${res.locals.baseUrl}/area` },
            { '@type': 'ListItem', position: 3, name: province.name, item: res.locals.canonicalUrl },
          ],
        },
      ],
    });
  } catch (err) {
    next(err);
  }
});

router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(
    ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /go/', `Sitemap: ${res.locals.baseUrl}/sitemap.xml`, ''].join('\n'),
  );
});

// คู่มือ "ใช้อะไรบ้าง" รวมสินค้าตามงาน
router.get('/guide/:slug', async (req, res, next) => {
  try {
    const base = guides.find(req.params.slug);
    if (!base) return next();
    const all = await db.listProducts({ pageSize: 500 });
    const guide = guides.build(base, all.items);
    const others = guides.buildAll(all.items).filter((g) => g.slug !== guide.slug);
    const shop = res.locals.shop;
    res.render('guide', {
      title: guide.title,
      fullTitle: `${guide.title} รวมของที่ต้องใช้ | ${shop.name}`,
      metaDescription: `${guide.title} ${guide.intro}`.slice(0, 300),
      ogImage: guide.covers[0] || '',
      guide,
      others,
      filters: { q: '', sort: 'newest', category: null, kind: '' },
    });
  } catch (err) {
    next(err);
  }
});

// บทความเปรียบเทียบ / วิธีเลือก (SEO)
router.get('/article/:slug', async (req, res, next) => {
  try {
    const base = articles.find(req.params.slug);
    if (!base) return next();
    const all = await db.listProducts({ pageSize: 500 });
    const article = articles.build(base, all.items);
    const site = res.locals.baseUrl;
    res.render('article', {
      title: article.title,
      fullTitle: `${article.title} | ${res.locals.shop.name}`,
      metaDescription: article.intro.slice(0, 300),
      ogImage: article.cover,
      ogType: 'article',
      article,
      others: articles.ARTICLES.filter((a) => a.slug !== article.slug),
      filters: { q: '', sort: 'newest', category: null, kind: '' },
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Article',
            headline: article.title,
            description: article.intro,
            image: article.cover || undefined,
            mainEntityOfPage: `${site}${article.href}`,
            author: { '@type': 'Organization', name: res.locals.shop.name, url: site },
            publisher: { '@type': 'Organization', name: res.locals.shop.name, logo: { '@type': 'ImageObject', url: `${site}/img/icon-512.png` } },
          },
          {
            '@type': 'FAQPage',
            mainEntity: article.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
          },
        ],
      },
    });
  } catch (err) {
    next(err);
  }
});

// หน้าของแต่งรายรุ่น (SEO)
router.get('/accessories/:slug', async (req, res, next) => {
  try {
    const page = accessories.find(req.params.slug);
    if (!page) return next();
    const all = await db.listProducts({ pageSize: 500 });
    const guide = accessories.build(page, all.items);
    const others = accessories.buildAll(all.items).filter((g) => g.slug !== guide.slug);
    const shop = res.locals.shop;
    const base = res.locals.baseUrl;
    const items = guide.steps.flatMap((s) => s.products);
    const prices = items.map((p) => Number(p.price)).filter((n) => n > 0);
    const from = prices.length ? Math.min(...prices) : 0;
    res.render('guide', {
      title: guide.title,
      fullTitle: `${guide.title} ${items.length} รายการ${from ? ' เริ่ม ' + format.formatPrice(from) : ''} | ${shop.name}`,
      metaDescription: guide.intro.slice(0, 300),
      ogImage: guide.covers[0] || '',
      guide,
      others,
      crumb: 'ของแต่งรถ',
      articles: articles.forPath(guide.href),
      groups: fbgroups.forPage(page.slug),
      filters: { q: '', sort: 'newest', category: null, kind: '' },
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'หน้าแรก', item: `${base}/` },
              { '@type': 'ListItem', position: 2, name: guide.short, item: `${base}${guide.href}` },
            ],
          },
          {
            '@type': 'ItemList',
            name: guide.title,
            numberOfItems: items.length,
            itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${base}/product/${p.id}`, name: p.title })),
          },
          {
            '@type': 'FAQPage',
            mainEntity: guide.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
          },
        ],
      },
    });
  } catch (err) {
    next(err);
  }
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
      { loc: `${base}/area`, priority: '0.7' },
      ...accessories.PAGES.map((g) => ({ loc: `${base}${g.href}`, priority: '0.8' })),
      ...articles.ARTICLES.map((a) => ({ loc: `${base}/article/${a.slug}`, priority: '0.7' })),
      ...guides.GUIDES.map((g) => ({ loc: `${base}/guide/${g.slug}`, priority: '0.7' })),
      ...areas.PROVINCES.map((p) => ({ loc: `${base}/area/${p.slug}`, priority: '0.6' })),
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
  const province = areas.home(shop);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'AutoPartsStore',
    name: shop.name,
    description: `${shop.tagline} ร้านอะไหล่รถยนต์มือสอง ${province.name} บริการทั่วภาคอีสาน`,
    url: res.locals.baseUrl,
    image: shop.heroImageUrl || undefined,
    logo: `${res.locals.baseUrl}/img/icon-512.png`,
    telephone: shop.phone || undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: shop.address || undefined,
      addressRegion: province.name,
      addressCountry: 'TH',
    },
    hasMap: shop.mapUrl || undefined,
    openingHours: shop.openHours || undefined,
    // พื้นที่ให้บริการ = ทุกจังหวัดในภาคอีสาน ให้ Google รู้ว่าร้านรับลูกค้าต่างจังหวัดด้วย
    areaServed: areas.PROVINCES.map((p) => ({ '@type': 'State', name: `${p.name} ประเทศไทย` })),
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
