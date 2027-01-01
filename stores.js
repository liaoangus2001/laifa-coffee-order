/**
 * 來發咖啡五家分店設定（每間分店擁有獨立菜單、獨立甜點白板、獨立接單看板與取餐序號）
 */

export const STORES = [
  {
    id: 'wall',
    name: '來發咖啡城',
    englishName: 'LAIFA Coffee Wall',
    area: '新北市土城區員仁里',
    orderPrefix: '城',
    tables: ['A1 窗邊', 'A2 窗邊', 'A3 雙人', 'A4 雙人', 'B1 四人', 'B2 長桌', '吧台 1', '吧台 2']
  },
  {
    id: 'good',
    name: '來發咖啡佳',
    englishName: 'LAIFA Coffee Good',
    area: '新北市樹林區中山里',
    orderPrefix: '佳',
    tables: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', '吧台 1', '吧台 2']
  },
  {
    id: 'ying',
    name: '來發咖啡鶯',
    englishName: 'LAIFA Coffee Ying',
    area: '鶯歌區館前路300號B8聚場新美',
    orderPrefix: '鶯',
    tables: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', '吧台 1', '吧台 2']
  },
  {
    id: 'lab',
    name: '來發咖啡所',
    englishName: 'LAIFA Coffee',
    area: '新北市樹林區樹興里',
    orderPrefix: '所',
    tables: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', '吧台 1', '吧台 2']
  },
  {
    id: 'shot',
    name: '來發咖啡峽',
    englishName: 'LAIFA Coffee Shot',
    area: '新北市三峽區龍埔里',
    orderPrefix: '峽',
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
