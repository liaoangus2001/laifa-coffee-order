/**
 * 來發咖啡五家分店設定（每間分店擁有獨立菜單、獨立甜點白板、獨立接單看板、取餐序號與門市優惠規則）
 */

const MEMBER_DISCOUNT_POLICY = {
  type: 'member',
  label: '來發會員優惠',
  shortTag: '已認定會員',
  staffBtnLabel: '認定會員',
  staffActiveLabel: '已認定會員 ✓',
  editCheckboxLabel: '認定為來發會員（全品項每件折 10 元）',
  perUnit: 'item',
  amount: 10,
  noticeText: '來發會員優惠由門市人員核對認定'
};

const MUSEUM_TICKET_POLICY = {
  type: 'museum-ticket',
  label: '美術館票根飲品折抵',
  shortTag: '已認定票根',
  staffBtnLabel: '認定美術館票根',
  staffActiveLabel: '已認定票根 ✓',
  editCheckboxLabel: '認定憑美術館票根（飲品每杯折 10 元・本店不適用會員制）',
  perUnit: 'drink',
  amount: 10,
  noticeText: '憑美術館票根飲品折 10 元（櫃檯核對）・本店不適用來發會員'
};

export const STORES = [
  {
    id: 'wall',
    name: '來發咖啡城',
    englishName: 'LAIFA Coffee Wall',
    area: '新北市土城區員仁里',
    orderPrefix: '城',
    takeoutDrinkDiscount: 20,
    oatMilkPrice: 20,
    supportsRoastLevel: false,
    discountPolicy: MEMBER_DISCOUNT_POLICY,
    tables: ['A1 窗邊', 'A2 窗邊', 'A3 雙人', 'A4 雙人', 'B1 四人', 'B2 長桌', '吧台 1', '吧台 2']
  },
  {
    id: 'good',
    name: '來發咖啡佳',
    englishName: 'LAIFA Coffee Good',
    area: '新北市樹林區中山里',
    orderPrefix: '佳',
    takeoutDrinkDiscount: 20,
    oatMilkPrice: 20,
    supportsRoastLevel: false,
    discountPolicy: MEMBER_DISCOUNT_POLICY,
    tables: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', '吧台 1', '吧台 2']
  },
  {
    id: 'ying',
    name: '來發咖啡鶯',
    englishName: 'LAIFA Coffee Ying・鶯聚',
    area: '鶯歌區館前路300號B8聚場新美',
    orderPrefix: '鶯',
    takeoutDrinkDiscount: 0,
    oatMilkPrice: 30,
    supportsRoastLevel: true,
    diningNoticeOverride: '因人手不足，內用仍以外帶杯為主；咖啡可選焙度且固定無調糖，每日甜點依白板供應。',
    discountPolicy: MUSEUM_TICKET_POLICY,
    tables: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', '吧台 1', '吧台 2']
  },
  {
    id: 'lab',
    name: '來發咖啡所',
    englishName: 'LAIFA Coffee',
    area: '新北市樹林區樹興里',
    orderPrefix: '所',
    takeoutDrinkDiscount: 20,
    oatMilkPrice: 20,
    supportsRoastLevel: false,
    discountPolicy: MEMBER_DISCOUNT_POLICY,
    tables: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', '吧台 1', '吧台 2']
  },
  {
    id: 'shot',
    name: '來發咖啡峽',
    englishName: 'LAIFA Coffee Shot',
    area: '新北市三峽區龍埔里',
    orderPrefix: '峽',
    takeoutDrinkDiscount: 20,
    oatMilkPrice: 20,
    supportsRoastLevel: false,
    discountPolicy: MEMBER_DISCOUNT_POLICY,
    tables: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', '吧台 1', '吧台 2']
  }
];

export function getStoreById(storeId) {
  if (!storeId) return null;
  const clean = String(storeId).trim().toLowerCase();
  return STORES.find((s) => s.id === clean) || null;
}

export function getStoreFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return getStoreById(params.get('store'));
}
