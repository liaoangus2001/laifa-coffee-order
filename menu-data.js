/**
 * 來發咖啡 LAIFA Coffee 參考菜單資料
 * 價格參考來發咖啡所／來發咖啡城／來發咖啡吧等門市常態品項與內用價位，
 * 外帶飲品自動享 20 元優惠，來發會員全品項每件折 10 元。
 */

export const TAKEOUT_DRINK_DISCOUNT = 20;
export const MEMBER_ITEM_DISCOUNT = 10;

export const CATEGORIES = [
  { id: 'all', name: '全部品項', subtitle: '自家烘焙咖啡與每日手作甜點' },
  { id: 'black', name: '黑咖啡・義式', subtitle: '經典配方豆與特調黑咖啡' },
  { id: 'latte', name: '拿鐵・特調', subtitle: '義式濃縮搭配小農鮮奶與風味層次' },
  { id: 'pour-over', name: '手沖單品', subtitle: '自家烘焙產區豆・手沖慢萃' },
  { id: 'tea', name: '茶飲・歐蕾', subtitle: '現泡原葉茶香與溫潤鮮奶' },
  { id: 'dessert', name: '每日手作甜點', subtitle: '櫃檯小白板限量供應・售完為止' }
];

export const TEMP_LABELS = {
  hot: '熱飲',
  iced: '冰飲'
};

export const ICE_OPTIONS = ['正常冰', '少冰', '微冰', '去冰'];
export const SUGAR_OPTIONS = ['無糖', '微糖', '半糖', '正常甜'];

export const DRINK_ADDONS = [
  { id: 'oat-milk', label: '換 Oatside 燕麥奶', price: 20 },
  { id: 'extra-shot', label: '加一份濃縮', price: 20 }
];

export const DESSERT_HEAT_OPTIONS = ['常溫享用', '微烤加熱'];

export const MENU_ITEMS = [
  /* ===== 黑咖啡・義式 ===== */
  {
    id: 'classic-black',
    category: 'black',
    name: '一般黑咖啡（美式）',
    price: 80,
    isDrink: true,
    tag: '',
    description: '自家烘焙義式配方，醇厚順口，尾韻帶有烘焙堅果與可可香。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '無糖',
    allowAddons: ['extra-shot']
  },
  {
    id: 'specialty-black',
    category: 'black',
    name: '精品黑咖啡',
    price: 100,
    isDrink: true,
    tag: '',
    description: '選用淺中焙單品豆萃取，酸質明亮、香氣乾淨俐落。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '無糖',
    allowAddons: ['extra-shot']
  },
  {
    id: 'espresso-40',
    category: 'black',
    name: 'ESPRESSO（40cc）',
    price: 80,
    isDrink: true,
    tag: '僅熱飲',
    description: '細緻厚實咖啡油脂，濃縮焦糖甜感與飽滿風味。',
    temps: ['hot'],
    defaultTemp: 'hot',
    iceAdjustable: false,
    sugarMode: 'fixed',
    fixedSugarLabel: '無糖',
    allowAddons: []
  },
  {
    id: 'pingtung-lemon',
    category: 'black',
    name: '屏東檸檬咖啡（西西里）',
    price: 120,
    isDrink: true,
    tag: '招牌',
    description: '屏東新鮮檸檬原汁結合濃縮咖啡，微酸甘甜、沁涼解膩。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '微糖',
    allowAddons: ['extra-shot']
  },
  {
    id: 'dirty-coffee',
    category: 'black',
    name: '冰髒咖啡 Dirty',
    price: 110,
    isDrink: true,
    tag: '人氣',
    description: '冰鎮鮮奶直上熱義式濃縮，大口飲下感受冷熱交錯的濃厚層次。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: false,
    fixedIceLabel: '無冰塊（冰鎮鮮奶）',
    sugarMode: 'fixed',
    fixedSugarLabel: '無糖',
    allowAddons: ['oat-milk']
  },

  /* ===== 拿鐵・特調 ===== */
  {
    id: 'classic-latte',
    category: 'latte',
    name: '一般拿鐵',
    price: 100,
    isDrink: true,
    tag: '',
    description: '經典配方濃縮與小農鮮奶交融，奶泡綿密順滑。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '無糖',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'flat-white',
    category: 'latte',
    name: 'Flat White 澳白',
    price: 100,
    isDrink: true,
    tag: '',
    description: '濃縮比例更厚重，搭配薄層微奶泡，突顯咖啡本味。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '無糖',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'specialty-latte',
    category: 'latte',
    name: '精品拿鐵',
    price: 130,
    isDrink: true,
    tag: '',
    description: '單品豆義式濃縮遇上鮮奶，帶出優雅果香與柔滑乳甜。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '無糖',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'brown-sugar-latte',
    category: 'latte',
    name: '台灣黑糖拿鐵咖啡',
    price: 120,
    isDrink: true,
    tag: '人氣',
    description: '上層鋪滿台灣黑糖炙燒成薄脆糖片，焦香濃郁迷人。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '微甜（炙燒黑糖）',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'rose-salt-latte',
    category: 'latte',
    name: '異國玫瑰海鹽拿鐵咖啡',
    price: 120,
    isDrink: true,
    tag: '招牌',
    description: '淡雅玫瑰花香點綴微鹹海鹽奶泡，溫柔細膩的店內人氣款。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '微糖',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'uji-matcha-coffee-latte',
    category: 'latte',
    name: '日本宇治抹茶拿鐵咖啡',
    price: 130,
    isDrink: true,
    tag: '',
    description: '宇治抹茶、小農鮮奶與義式濃縮三重漸層，茶香與咖香並陳。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '甜度固定',
    allowAddons: ['oat-milk']
  },
  {
    id: 'valrhona-mocha',
    category: 'latte',
    name: '法芙娜可可拿鐵咖啡',
    price: 150,
    isDrink: true,
    tag: '',
    description: '法國法芙娜頂級可可粉調和濃縮與鮮奶，苦甜厚實。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '微苦甜固定',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'oatside-latte',
    category: 'latte',
    name: 'Oatside 燕麥奶拿鐵',
    price: 120,
    isDrink: true,
    tag: '植物奶',
    description: '以香濃 Oatside 燕麥奶取代鮮奶，麥香滑順無乳糖負擔。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '無糖',
    allowAddons: ['extra-shot']
  },

  /* ===== 手沖單品 ===== */
  {
    id: 'drip-yirgacheffe',
    category: 'pour-over',
    name: '衣索比亞 耶加雪菲',
    price: 120,
    isDrink: true,
    tag: '淺焙',
    description: '水洗處理｜白花茉莉、柑橘果酸、尾韻如檸檬紅茶般清甜。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '無糖',
    allowAddons: []
  },
  {
    id: 'drip-costa-rica',
    category: 'pour-over',
    name: '哥斯大黎加 音樂家系列',
    price: 130,
    isDrink: true,
    tag: '淺中焙',
    description: '葡萄乾蜜處理｜熟成莓果、蜂蜜甜香、口感圓潤飽滿。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '無糖',
    allowAddons: []
  },
  {
    id: 'drip-guatemala',
    category: 'pour-over',
    name: '瓜地馬拉 薇薇特南果',
    price: 110,
    isDrink: true,
    tag: '中深焙',
    description: '水洗處理｜烘烤杏仁、黑巧克力與焦糖甜感，厚實沉穩。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '無糖',
    allowAddons: []
  },

  /* ===== 茶飲・歐蕾 ===== */
  {
    id: 'uva-milk-tea',
    category: 'tea',
    name: '斯里蘭卡烏瓦鮮奶茶',
    price: 100,
    isDrink: true,
    tag: '',
    description: '嚴選斯里蘭卡烏瓦紅茶現泡，結合小農鮮奶，茶香溫潤不澀。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '微糖',
    allowAddons: ['oat-milk']
  },
  {
    id: 'honey-sencha-milk-tea',
    category: 'tea',
    name: '日本蜂蜜煎茶鮮奶茶',
    price: 110,
    isDrink: true,
    tag: '人氣',
    description: '清雅日式煎茶調和天然蜂蜜與鮮奶，入口柔和回甘。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '蜂蜜微甜',
    allowAddons: ['oat-milk']
  },
  {
    id: 'chamomile-milk-tea',
    category: 'tea',
    name: '洋甘菊煎奶茶',
    price: 110,
    isDrink: true,
    tag: '',
    description: '舒緩洋甘菊花香揉合清爽煎茶與鮮奶，尾韻淡雅清香。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'adjustable',
    defaultSugar: '微糖',
    allowAddons: ['oat-milk']
  },
  {
    id: 'uji-matcha-aulait',
    category: 'tea',
    name: '日本宇治抹茶歐蕾',
    price: 110,
    isDrink: true,
    tag: '無咖啡',
    description: '純粹宇治抹茶刷融小農鮮奶，微苦回甘、茶韻濃厚。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '甜度固定',
    allowAddons: ['oat-milk']
  },

  /* ===== 每日手作甜點 ===== */
  {
    id: 'cinnamon-roll',
    category: 'dessert',
    name: '來發肉桂捲（粗人肉桂捲）',
    price: 110,
    isDrink: false,
    tag: '限量',
    description: '溫和肉桂香氣不刺鼻，底部裹著焦糖微脆口感，每日限量出爐。',
    canHeat: true,
    defaultHeat: '微烤加熱'
  },
  {
    id: 'whisky-tiramisu',
    category: 'dessert',
    name: '隨便做的提拉米蘇（威士忌）',
    price: 140,
    isDrink: false,
    tag: '招牌',
    description: '手指餅乾浸潤威士忌酒香與濃縮咖啡，馬斯卡彭滑順濕潤。',
    canHeat: false
  },
  {
    id: 'cheesecake-berry',
    category: 'dessert',
    name: '養家命脈生起司・莓果',
    price: 120,
    isDrink: false,
    tag: '人氣',
    description: '綿密濃厚的重乳酪生起司，搭配微酸手工莓果果醬解膩。',
    canHeat: false
  },
  {
    id: 'cheesecake-oreo',
    category: 'dessert',
    name: '養家命脈生起司・OREO',
    price: 120,
    isDrink: false,
    tag: '',
    description: '濃郁生起司融合酥脆巧克力餅乾碎，苦甜口感層次分明。',
    canHeat: false
  },
  {
    id: 'cheesecake-matcha',
    category: 'dessert',
    name: '養家命脈生起司・宇治抹茶',
    price: 130,
    isDrink: false,
    tag: '',
    description: '醇苦宇治抹茶與生乳酪完美融合，尾韻清爽回甘。',
    canHeat: false
  },
  {
    id: 'basque-cheesecake',
    category: 'dessert',
    name: '焦糖巴斯克乳酪蛋糕',
    price: 130,
    isDrink: false,
    tag: '',
    description: '高溫烘烤出微苦焦香外皮，內層呈現半熟流心般的絲滑質地。',
    canHeat: false
  }
];
