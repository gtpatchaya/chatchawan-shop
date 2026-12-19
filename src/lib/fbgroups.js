// กลุ่ม Facebook ซื้อขายอะไหล่/ของแต่ง แยกตามรุ่น (กลุ่มสาธารณะ สมาชิกเยอะ โพสต์ทุกวัน)
// ตัวเลขสมาชิกและโพสต์ต่อวันอ้างอิงจากหน้าค้นหากลุ่มของ Facebook เมื่อ ธ.ค. 2026
const g = (id, name, members, perDay) => ({ url: `https://www.facebook.com/groups/${id}`, name, members, perDay });

const GROUPS = {
  dmax: [
    g('597273460918099', 'อีซูซุ ISUZU D-MAX 2020-2024 ห้องซื้อ ขาย', '5.1 แสน', '90+'),
    g('401461599670254', 'ซื้อขายอะไหล่แปลงหน้า Isuzu D-Max 2020-2028', '5.3 หมื่น', '90+'),
    g('602723795120087', 'ห้องซื้อ-ขาย อะไหล่แท้ถอด ISUZU', '5.1 หมื่น', '90+'),
    g('970706486644628', 'ซื้อ-ขาย อะไหล่ ISUZU ทุกรุ่น', '3.8 หมื่น', '90+'),
  ],
  revo: [
    g('2580764501953685', 'ขายอะไหล่รีโว่ถอด ของแต่งรีโว่', '2.1 แสน', '90+'),
    g('RevoMarket', 'ห้องซื้อขาย REVO CLUB THAILAND', '1.7 แสน', '90+'),
    g('696321707444620', 'ห้องซื้อขาย อะไหล่ Revo', '1 แสน', '90+'),
    g('729685695092991', 'ห้องซื้อขาย อะไหล่แต่ง Fortuner Revo Travo', '5.7 หมื่น', '90+'),
  ],
  ranger: [
    g('236956640465475', 'ห้องซื้อขาย Ford Ranger Raptor', '4.6 หมื่น', '90+'),
    g('FordRangerClubThailandMarket', 'ตลาดนัด Ford Ranger Club Thailand', '3.3 หมื่น', '80+'),
    g('1326844908054528', 'ห้องซื้อขาย Ford Ranger Raptor & Wildtrak', '2.3 หมื่น', '70+'),
    g('876704002396332', 'RANGER T6 / BT-50 Market ตลาดอะไหล่ Ranger', '1.6 หมื่น', '40+'),
  ],
  ev: [
    g('714267751227311', 'JAECOO J5 EV THAILAND', '3 แสน', '60+'),
    g('735185977856032', 'BYD Atto 3 Club Thailand', '2 แสน', '50+'),
    g('152147804339745', 'BYD Dolphin Club Thailand', '2 แสน', '40+'),
    g('geelyex5thailand', 'GEELY EX2 THAILAND', '1.3 แสน', '40+'),
    g('1217236596863369', 'MG S5 EV TH (กลุ่มผู้ใช้จริง)', '6.6 หมื่น', '30+'),
  ],
};

// หน้าของแต่ง /accessories/<slug> ใช้ key ไม่ตรงกับหน้าแรกบางตัว
const BY_PAGE = { dmax: 'dmax', revo: 'revo', 'ford-ranger': 'ranger', ev: 'ev' };

module.exports = { GROUPS, forKey: (k) => GROUPS[k] || [], forPage: (slug) => GROUPS[BY_PAGE[slug]] || [] };
