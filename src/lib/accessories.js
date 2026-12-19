// หน้าของแต่งรายรุ่น สำหรับ SEO: /accessories/<slug>
// ใช้ระบบจัดกลุ่มเดียวกับคู่มือ (guides.build) แต่ดึงเฉพาะสินค้าในหมวดของรุ่นนั้น
const guides = require('./guides');

const LIGHT_HEAD = /ไฟหน้า|โคมไฟหน้า|หลอดไฟหน้า|ไฟตัดหมอก/i;
const LIGHT_TAIL = /ไฟท้าย|ไฟเบรค|ไฟเบรก/i;
const GRILLE = /กระจัง|โลโก้|logo/i;
const ANY = /./;

function steps(model) {
  return [
    {
      name: `ไฟหน้า ${model}`,
      tip: 'ไฟหน้าโปรเจคเตอร์และหลอด LED ช่วยให้มองถนนกลางคืนชัดขึ้น ดูปีรถและแบบขั้วไฟให้ตรงก่อนสั่ง',
      re: LIGHT_HEAD,
    },
    {
      name: `ไฟท้าย ${model}`,
      tip: 'ไฟท้าย LED สว่าง เห็นชัดจากระยะไกล และเปลี่ยนลุคท้ายรถได้ทันที ส่วนใหญ่ปลั๊กตรงรุ่น ไม่ต้องตัดต่อสายไฟ',
      re: LIGHT_TAIL,
    },
    {
      name: `กระจังหน้าและโลโก้ ${model}`,
      tip: 'เปลี่ยนกระจังหน้าเป็นงานที่เปลี่ยนหน้าตารถได้มากที่สุด เลือกให้ตรงปีและตัวรถ (ตัวสูง/ตัวเตี้ย)',
      re: GRILLE,
    },
    {
      name: `ของแต่ง ${model} อื่นๆ`,
      tip: 'คิ้วกันสาด ครอบไฟ และชุดแต่งเสริมความหล่อ ติดตั้งง่ายด้วยเทปกาวสองหน้า',
      re: ANY,
    },
  ];
}

const PAGES = [
  {
    slug: 'dmax',
    category: 'dmax-accessories',
    name: 'D-Max',
    brand: 'Isuzu',
    title: 'ของแต่ง D-Max ไฟหน้า ไฟท้าย กระจังหน้า ขายดี',
    short: 'ของแต่ง D-Max',
    intro:
      'รวมของแต่ง Isuzu D-Max (ดีแม็ก) ตัวขายดี ทั้งไฟหน้าโปรเจคเตอร์ ไฟท้าย LED กระจังหน้า X-Series และคิ้วกันสาด ใส่ได้ตั้งแต่ D-Max รุ่นแรก 2002 ไปจนถึง All New D-Max และ D-Max 2020 ขึ้นไป ราคาเริ่มต้นหลักร้อย สั่งผ่าน Shopee ได้เลย',
    faq: [
      ['ไฟท้าย D-Max LED ใส่แทนของเดิมได้เลยไหม', 'ไฟท้ายส่วนใหญ่ในหน้านี้เป็นแบบปลั๊กตรงรุ่น ถอดของเดิมแล้วเสียบได้เลย แต่ต้องเลือกให้ตรงปีรถ เช่น 2012-2019 (All New) หรือ 2020 ขึ้นไป เพราะทรงโคมต่างกัน'],
      ['ไฟหน้า D-Max ปี 2007-2011 กับ 2012-2016 ใช้แทนกันได้ไหม', 'ใช้แทนกันไม่ได้ ทรงโคมและจุดยึดต่างกัน ดูปีรถในชื่อสินค้าให้ตรงก่อนสั่ง'],
      ['กระจังหน้า D-Max ใส่กับตัวเตี้ยและตัวสูงได้ไหม', 'บางรุ่นใส่ได้ทั้ง 2WD และ 4WD บางรุ่นแยก ให้อ่านรายละเอียดในหน้าสินค้า หรือทัก LINE ถามร้านก่อนสั่ง'],
    ],
  },
  {
    slug: 'revo',
    category: 'revo-accessories',
    name: 'Revo',
    brand: 'Toyota',
    title: 'ของแต่ง Revo ไฟหน้า ไฟท้าย กระจังหน้า ขายดี',
    short: 'ของแต่ง Revo',
    intro:
      'รวมของแต่ง Toyota Hilux Revo (รีโว่) ตัวขายดี ทั้งไฟหน้า LED โปรเจคเตอร์ ไฟท้าย LED ไฟเบรคดวงที่ 3 กระจังหน้า Z Edition และโลโก้เคลือบแก้ว ใส่ได้ตั้งแต่ Revo 2015 จนถึง Revo Rocco และรุ่นปี 2024-2025 สั่งผ่าน Shopee ได้เลย',
    faq: [
      ['ไฟท้าย Revo ใส่ได้ทุกปีไหม', 'ไฟท้าย Revo ปี 2015 ถึงปัจจุบันใช้ทรงโคมเดียวกันเกือบทุกรุ่น แต่บางรุ่นเป็นไฟ LED ที่ต้องใช้ปลั๊กเฉพาะ อ่านปีรถในชื่อสินค้าก่อนสั่ง'],
      ['ไฟหน้า Revo 2015-2019 ใส่กับ Revo 2020 ได้ไหม', 'ใส่แทนกันไม่ได้ Revo 2020 ขึ้นไปเปลี่ยนทรงไฟหน้าใหม่ ต้องเลือกรุ่นที่ตรงปี'],
      ['กระจังหน้า Revo เปลี่ยนเองได้ไหม', 'เปลี่ยนเองได้ ใช้ไขควงและถอดกิ๊บล็อค ใช้เวลาไม่นาน ถ้ากิ๊บหักเปลี่ยนกิ๊บใหม่ได้ในราคาไม่กี่บาท'],
    ],
  },
  {
    slug: 'ford-ranger',
    category: 'ranger-accessories',
    name: 'Ford Ranger',
    brand: 'Ford',
    title: 'ของแต่ง Ford Ranger ไฟหน้า ไฟท้าย กระจังหน้า ขายดี',
    short: 'ของแต่ง Ranger',
    intro:
      'รวมของแต่ง Ford Ranger (ฟอร์ด เรนเจอร์) ตัวขายดี ทั้งหลอดไฟหน้า LED ไฟท้าย Wildtrak กระจังหน้าแต่ง LED ครอบไฟหน้า-ไฟท้าย และโลโก้ Raptor ใส่ได้ตั้งแต่ Ranger T6 ปี 2012 จนถึง Next-Gen สั่งผ่าน Shopee ได้เลย',
    faq: [
      ['ไฟท้าย Ford Ranger 2012-2019 ใส่ Wildtrak ได้ไหม', 'ได้ ไฟท้าย Ranger T6 ปี 2012-2019 ใช้ทรงเดียวกันทั้ง XLT และ Wildtrak เลือกสีเลนส์ได้ตามชอบ'],
      ['หลอดไฟหน้า LED Ranger ต้องตัดต่อสายไหม', 'หลอด LED ขั้วตรงรุ่นเสียบแทนหลอดเดิมได้เลย ไม่ต้องตัดต่อสาย'],
      ['ครอบไฟ Ranger ติดตั้งยังไง', 'ครอบไฟส่วนใหญ่ติดด้วยเทปกาว 3M ทำความสะอาดผิวรถก่อนติด ไม่ต้องเจาะรู'],
    ],
  },
].map((p) => ({ ...p, steps: steps(p.name), href: `/accessories/${p.slug}` }));

function find(slug) {
  return PAGES.find((p) => p.slug === slug) || null;
}

function build(page, products) {
  return { ...guides.build(page, products), faq: page.faq, href: page.href };
}

function buildAll(products) {
  return PAGES.map((p) => build(p, products)).filter((p) => p.total > 0);
}

function bySlugOfCategory(categorySlug) {
  return PAGES.find((p) => p.category === categorySlug) || null;
}

module.exports = { PAGES, find, build, buildAll, bySlugOfCategory };
