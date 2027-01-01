/**
 * 來發咖啡 LAIFA Coffee 菜單資料
 * 全門市共同規則：
 * - 所有咖啡皆不可調整甜度
 * - 冰塊僅提供：正常冰、少冰、去冰
 * 各門市差異：
 * - 來發咖啡鶯（ying）：專屬菜單（含 300cc/480cc、淺/中/深焙可開關、換燕麥奶 +$30、輕食米堡/咖哩飯、美術館票根飲品折 $10）
 */

export const TAKEOUT_DRINK_DISCOUNT = 20;
export const MEMBER_ITEM_DISCOUNT = 10;

export const COFFEE_CATEGORIES = new Set(['black', 'latte', 'pour-over']);
export const ROAST_LEVELS = ['淺焙', '中焙', '深焙'];

export const CATEGORIES = [
  { id: 'all', name: '全部品項', subtitle: '自家烘焙咖啡與每日手作甜點' },
  { id: 'black', name: '黑咖啡・義式', subtitle: '經典配方豆與特調黑咖啡' },
  { id: 'latte', name: '拿鐵・特調', subtitle: '義式濃縮搭配小農鮮奶與風味層次' },
  { id: 'pour-over', name: '手沖單品', subtitle: '自家烘焙產區豆・手沖慢萃' },
  { id: 'tea', name: '茶飲・歐蕾', subtitle: '現泡原葉茶香與溫潤鮮奶' },
  { id: 'food', name: '輕食・飯類', subtitle: '現點現做熱食餐點' },
  { id: 'dessert', name: '每日手作甜點', subtitle: '櫃檯小白板限量供應・售完為止' }
];

export const TEMP_LABELS = {
  hot: '熱飲',
  iced: '冰飲'
};

// 全門市統一：冰塊僅提供正常冰、少冰、去冰
export const ICE_OPTIONS = ['正常冰', '少冰', '去冰'];
export const SUGAR_OPTIONS = ['無糖', '微糖', '半糖', '正常甜'];

export const DRINK_ADDONS = [
  { id: 'oat-milk', label: '換 Oatside 燕麥奶', price: 20 },
  { id: 'extra-shot', label: '加一份濃縮', price: 20 }
];

export const DESSERT_HEAT_OPTIONS = ['常溫享用', '微烤加熱'];

export function getDrinkAddonPrice(addonId, store) {
  if (addonId === 'oat-milk') {
    return Number(store?.oatMilkPrice) || 20;
  }
  const found = DRINK_ADDONS.find((a) => a.id === addonId);
  return found ? found.price : 0;
}

export function isCoffeeItem(item) {
  if (!item) return false;
  if (item.isCoffee === true) return true;
  return COFFEE_CATEGORIES.has(item.category);
}

/**
 * 預設常態菜單（來發咖啡城／佳／所／峽）
 * 所有咖啡品項皆固定不可調整甜度（sugarMode: 'none'）
 */
export const MENU_ITEMS = [
  /* ===== 黑咖啡・義式 ===== */
  {
    id: 'classic-black',
    category: 'black',
    name: '一般黑咖啡（美式）',
    price: 80,
    isDrink: true,
    isCoffee: true,
    tag: '',
    description: '自家烘焙義式配方，醇厚順口，尾韻帶有烘焙堅果與可可香。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['extra-shot']
  },
  {
    id: 'specialty-black',
    category: 'black',
    name: '精品黑咖啡',
    price: 100,
    isDrink: true,
    isCoffee: true,
    tag: '',
    description: '選用淺中焙單品豆萃取，酸質明亮、香氣乾淨俐落。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['extra-shot']
  },
  {
    id: 'espresso-40',
    category: 'black',
    name: 'ESPRESSO（40cc）',
    price: 80,
    isDrink: true,
    isCoffee: true,
    tag: '僅熱飲',
    description: '細緻厚實咖啡油脂，濃縮焦糖甜感與飽滿風味。',
    temps: ['hot'],
    defaultTemp: 'hot',
    iceAdjustable: false,
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'pingtung-lemon',
    category: 'black',
    name: '屏東檸檬咖啡（西西里）',
    price: 120,
    isDrink: true,
    isCoffee: true,
    tag: '招牌',
    description: '屏東新鮮檸檬原汁結合濃縮咖啡，微酸甘甜、沁涼解膩。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['extra-shot']
  },
  {
    id: 'dirty-coffee',
    category: 'black',
    name: '冰髒咖啡 Dirty',
    price: 110,
    isDrink: true,
    isCoffee: true,
    tag: '人氣',
    description: '冰鎮鮮奶直上熱義式濃縮，大口飲下感受冷熱交錯的濃厚層次。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: false,
    fixedIceLabel: '無冰塊（冰鎮鮮奶）',
    sugarMode: 'none',
    allowAddons: ['oat-milk']
  },

  /* ===== 拿鐵・特調 ===== */
  {
    id: 'classic-latte',
    category: 'latte',
    name: '一般拿鐵',
    price: 100,
    isDrink: true,
    isCoffee: true,
    tag: '',
    description: '經典配方濃縮與小農鮮奶交融，奶泡綿密順滑。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'flat-white',
    category: 'latte',
    name: 'Flat White 澳白',
    price: 100,
    isDrink: true,
    isCoffee: true,
    tag: '',
    description: '濃縮比例更厚重，搭配薄層微奶泡，突顯咖啡本味。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'specialty-latte',
    category: 'latte',
    name: '精品拿鐵',
    price: 130,
    isDrink: true,
    isCoffee: true,
    tag: '',
    description: '單品豆義式濃縮遇上鮮奶，帶出優雅果香與柔滑乳甜。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'brown-sugar-latte',
    category: 'latte',
    name: '台灣黑糖拿鐵咖啡',
    price: 120,
    isDrink: true,
    isCoffee: true,
    tag: '人氣',
    description: '上層鋪滿台灣黑糖炙燒成薄脆糖片，焦香濃郁迷人。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'rose-salt-latte',
    category: 'latte',
    name: '異國玫瑰海鹽拿鐵咖啡',
    price: 120,
    isDrink: true,
    isCoffee: true,
    tag: '招牌',
    description: '淡雅玫瑰花香點綴微鹹海鹽奶泡，溫柔細膩的店內人氣款。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'uji-matcha-coffee-latte',
    category: 'latte',
    name: '日本宇治抹茶拿鐵咖啡',
    price: 130,
    isDrink: true,
    isCoffee: true,
    tag: '',
    description: '宇治抹茶、小農鮮奶與義式濃縮三重漸層，茶香與咖香並陳。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk']
  },
  {
    id: 'valrhona-mocha',
    category: 'latte',
    name: '法芙娜可可拿鐵咖啡',
    price: 150,
    isDrink: true,
    isCoffee: true,
    tag: '',
    description: '法國法芙娜頂級可可粉調和濃縮與鮮奶，苦甜厚實。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk', 'extra-shot']
  },
  {
    id: 'oatside-latte',
    category: 'latte',
    name: 'Oatside 燕麥奶拿鐵',
    price: 120,
    isDrink: true,
    isCoffee: true,
    tag: '植物奶',
    description: '以香濃 Oatside 燕麥奶取代鮮奶，麥香滑順無乳糖負擔。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['extra-shot']
  },

  /* ===== 手沖單品 ===== */
  {
    id: 'hand-drip',
    category: 'pour-over',
    name: '手沖單品（櫃檯確認豆款）',
    price: 120,
    isDrink: true,
    isCoffee: true,
    isPourOver: true,
    tag: '櫃檯確認',
    description: '手沖豆單依當日烘焙供應，請先至櫃檯詢問今日豆款，或下單後至櫃檯確認風味。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },

  /* ===== 茶飲・歐蕾 ===== */
  {
    id: 'uva-milk-tea',
    category: 'tea',
    name: '斯里蘭卡烏瓦鮮奶茶',
    price: 100,
    isDrink: true,
    isCoffee: false,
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
    isCoffee: false,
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
    isCoffee: false,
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
    isCoffee: false,
    tag: '無咖啡',
    description: '純粹宇治抹茶刷融小農鮮奶，微苦回甘、茶韻濃厚。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '甜度固定',
    allowAddons: ['oat-milk']
  }
];

/**
 * 來發咖啡鶯（LAIFA Coffee Ying・鶯聚）專屬菜單（依門市實體菜單建置）
 * - 咖啡可選淺／中／深焙（員工端可關閉當日缺豆的焙度）
 * - 換燕麥奶額外加價 $30
 * - 憑美術館票根飲品折 $10（由員工端認定，不走會員制）
 */
export const YING_MENU_ITEMS = [
  /* ===== Specialty COFFEE ===== */
  {
    id: 'ying-hand-drip',
    category: 'pour-over',
    name: '精選手沖（240cc）',
    price: 200,
    isDrink: true,
    isCoffee: true,
    isPourOver: true,
    roastSelectable: true,
    tag: '櫃檯確認',
    description: '每日精選單品豆手沖（Hand Drip），可先至櫃檯詢問今日豆單，或下單後至櫃檯確認。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'ying-espresso',
    category: 'black',
    name: '咖啡濃縮（30cc）',
    price: 120,
    isDrink: true,
    isCoffee: true,
    roastSelectable: true,
    tag: '30-40ML',
    description: 'Espresso 30-40cc，份量只有 30-40ML。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: false,
    fixedIceLabel: '固定冰量',
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'ying-americano',
    category: 'black',
    name: '美式咖啡',
    price: 120,
    sizes: [
      { label: '300cc', price: 120 },
      { label: '480cc', price: 140 }
    ],
    isDrink: true,
    isCoffee: true,
    roastSelectable: true,
    tag: '',
    description: '三款精選音樂配方豆做成的黑咖啡（Americano）。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'ying-latte',
    category: 'latte',
    name: '拿鐵咖啡',
    price: 140,
    sizes: [
      { label: '300cc', price: 140 },
      { label: '480cc', price: 160 }
    ],
    isDrink: true,
    isCoffee: true,
    roastSelectable: true,
    tag: '',
    description: 'Espresso／鮮奶／奶泡（Latte）。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk']
  },
  {
    id: 'ying-cappuccino',
    category: 'latte',
    name: '熱卡布奇諾（240cc）',
    price: 140,
    isDrink: true,
    isCoffee: true,
    roastSelectable: true,
    tag: '僅熱飲',
    description: '咖啡重／奶泡多／鮮奶較拿鐵少／只有熱的（Cappuccino）。',
    temps: ['hot'],
    defaultTemp: 'hot',
    iceAdjustable: false,
    sugarMode: 'none',
    allowAddons: ['oat-milk']
  },
  {
    id: 'ying-flat-white',
    category: 'latte',
    name: '熱馥列白（240cc）',
    price: 140,
    isDrink: true,
    isCoffee: true,
    roastSelectable: true,
    tag: '僅熱飲',
    description: '咖啡重／奶泡薄／鮮奶較拿鐵少／只有熱的（Flat White）。',
    temps: ['hot'],
    defaultTemp: 'hot',
    iceAdjustable: false,
    sugarMode: 'none',
    allowAddons: ['oat-milk']
  },
  {
    id: 'ying-dirty',
    category: 'latte',
    name: '髒咖啡（200cc）',
    price: 150,
    isDrink: true,
    isCoffee: true,
    roastSelectable: true,
    tag: '僅冰飲',
    description: '熱／濃的濃縮先入口，冰鮮奶從後方堆疊口感層次，不能攪開（Dirty Coffee）。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: false,
    fixedIceLabel: '無冰塊（冰鎮鮮奶）',
    sugarMode: 'none',
    allowAddons: ['oat-milk']
  },

  /* ===== Other Drink（特調咖啡與其他飲品）===== */
  {
    id: 'ying-honey-sencha-latte-coffee',
    category: 'latte',
    name: '蜂蜜煎奶茶咖啡（480cc）',
    price: 180,
    isDrink: true,
    isCoffee: true,
    roastSelectable: false,
    tag: '特調',
    description: '日式煎茶與中焙濃縮製成咖啡拿鐵。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk']
  },
  {
    id: 'ying-watermelon-coconut-coffee',
    category: 'latte',
    name: '冰西瓜椰子咖啡（480cc）',
    price: 170,
    isDrink: true,
    isCoffee: true,
    roastSelectable: false,
    tag: '僅冰飲',
    description: '西瓜椰子汁＋中焙咖啡。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'ying-apple-sparkling-coffee',
    category: 'latte',
    name: '100% 冰蘋果氣泡咖啡（480cc）',
    price: 180,
    isDrink: true,
    isCoffee: true,
    roastSelectable: true,
    tag: '僅冰飲',
    description: '100% 蘋果汁＋濃縮咖啡＋氣泡水。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'ying-fresh-milk',
    category: 'tea',
    name: '小農鮮奶',
    price: 120,
    sizes: [
      { label: '300cc', price: 120 },
      { label: '480cc', price: 140 }
    ],
    isDrink: true,
    isCoffee: false,
    tag: '',
    description: '小農純鮮奶（Whole Milk）。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: ['oat-milk']
  },
  {
    id: 'ying-strawberry-milk',
    category: 'tea',
    name: '草莓鮮奶（480cc）',
    price: 150,
    isDrink: true,
    isCoffee: false,
    tag: '',
    description: '小農純鮮奶＋法國草莓醬。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '草莓果醬微甜',
    allowAddons: ['oat-milk']
  },
  {
    id: 'ying-honey-sencha',
    category: 'tea',
    name: '日式蜂蜜煎茶（480cc）',
    price: 120,
    isDrink: true,
    isCoffee: false,
    tag: '',
    description: '一種日式綠茶加蜂蜜清甜（Japanese Green Honey Tea）。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '蜂蜜清甜',
    allowAddons: []
  },
  {
    id: 'ying-sencha-milk-tea',
    category: 'tea',
    name: '日式煎奶茶（480cc）',
    price: 140,
    isDrink: true,
    isCoffee: false,
    tag: '',
    description: '一種日式綠茶加蜂蜜清甜再加小農鮮奶。',
    temps: ['hot', 'iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'fixed',
    fixedSugarLabel: '蜂蜜清甜',
    allowAddons: ['oat-milk']
  },
  {
    id: 'ying-chamomile',
    category: 'tea',
    name: '洋甘菊茶（480cc）',
    price: 140,
    isDrink: true,
    isCoffee: false,
    tag: '無咖啡因',
    description: '無咖啡因花草茶（Chamomile tea）。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'ying-rose-jujube',
    category: 'tea',
    name: '玫瑰紅棗茶（480cc）',
    price: 140,
    isDrink: true,
    isCoffee: false,
    tag: '無咖啡因',
    description: '無咖啡因養生花果茶（Rose and Jujube Tea）。',
    temps: ['hot', 'iced'],
    defaultTemp: 'hot',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'ying-watermelon-coconut',
    category: 'tea',
    name: '冰西瓜椰子汁（480cc）',
    price: 130,
    isDrink: true,
    isCoffee: false,
    tag: '僅冰飲',
    description: '西瓜椰子汁（Watermelon Coconut Water）。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },
  {
    id: 'ying-apple-sparkling',
    category: 'tea',
    name: '100% 冰蘋果氣泡（480cc）',
    price: 140,
    isDrink: true,
    isCoffee: false,
    tag: '僅冰飲',
    description: '100% 蘋果汁＋氣泡水（Apple juice + Sparkling Water）。',
    temps: ['iced'],
    defaultTemp: 'iced',
    iceAdjustable: true,
    sugarMode: 'none',
    allowAddons: []
  },

  /* ===== Food（輕食・飯類）===== */
  {
    id: 'ying-rice-burger',
    category: 'food',
    name: '喜生豬肉／全素米堡',
    price: 130,
    isDrink: false,
    isCoffee: false,
    tag: '熱食',
    description: '樹林知名米漢堡公司供應，提供豬肉／全素兩種口味。',
    choicesLabel: '口味選擇',
    choices: ['豬肉', '全素']
  },
  {
    id: 'ying-curry-pork-rice',
    category: 'food',
    name: '港式咖哩豬肉飯',
    price: 250,
    isDrink: false,
    isCoffee: false,
    tag: '微辣',
    description: '小朋友敢吃的微辣港式咖哩豬肉飯（Curry Pork Rice）。'
  }
];

/**
 * 常用手沖豆單快速範本（員工可於「今日手沖名單」一鍵加入或自由填寫）
 */
export const POUR_OVER_BEAN_PRESETS = [
  { id: 'bean-yirgacheffe', name: '衣索比亞 耶加雪菲', roast: '淺焙', price: 0, note: '水洗｜茉莉花香、柑橘、檸檬紅茶尾韻', soldOut: false },
  { id: 'bean-costa-rica', name: '哥斯大黎加 音樂家系列', roast: '淺中焙', price: 0, note: '葡萄乾蜜處理｜莓果、蜂蜜甜感', soldOut: false },
  { id: 'bean-guatemala', name: '瓜地馬拉 薇薇特南果', roast: '中深焙', price: 0, note: '水洗｜烤杏仁、黑巧克力、圓潤厚實', soldOut: false },
  { id: 'bean-kenya', name: '肯亞 AA', roast: '淺焙', price: 0, note: '黑醋栗、烏梅酸甜、飽滿多汁', soldOut: false },
  { id: 'bean-mandheling', name: '印尼 黃金曼特寧', roast: '深焙', price: 0, note: '草本香料、焦糖奶油、醇厚回甘', soldOut: false }
];

/**
 * 常用甜點範本（各店皆依當日白板由員工上架）
 */
export const DESSERT_PRESETS = [
  {
    id: 'cinnamon-roll',
    name: '來發肉桂捲（粗人肉桂捲）',
    price: 110,
    tag: '限量',
    description: '溫和肉桂香氣不刺鼻，底部裹著焦糖微脆口感，每日限量出爐。',
    canHeat: true,
    soldOut: false
  },
  {
    id: 'whisky-tiramisu',
    name: '隨便做的提拉米蘇（威士忌）',
    price: 140,
    tag: '招牌',
    description: '手指餅乾浸潤威士忌酒香與濃縮咖啡，馬斯卡彭滑順濕潤。',
    canHeat: false,
    soldOut: false
  },
  {
    id: 'cheesecake-berry',
    name: '養家命脈生起司・莓果',
    price: 120,
    tag: '人氣',
    description: '綿密濃厚的重乳酪生起司，搭配微酸手工莓果果醬解膩。',
    canHeat: false,
    soldOut: false
  },
  {
    id: 'cheesecake-oreo',
    name: '養家命脈生起司・OREO',
    price: 120,
    tag: '',
    description: '濃郁生起司融合酥脆巧克力餅乾碎，苦甜口感層次分明。',
    canHeat: false,
    soldOut: false
  },
  {
    id: 'cheesecake-matcha',
    name: '養家命脈生起司・宇治抹茶',
    price: 130,
    tag: '',
    description: '醇苦宇治抹茶與生乳酪完美融合，尾韻清爽回甘。',
    canHeat: false,
    soldOut: false
  },
  {
    id: 'basque-cheesecake',
    name: '焦糖巴斯克乳酪蛋糕',
    price: 130,
    tag: '',
    description: '高溫烘烤出微苦焦香外皮，內層呈現半熟流心般的絲滑質地。',
    canHeat: false,
    soldOut: false
  }
];

export const YING_DESSERT_PRESETS = [
  {
    id: 'ying-caramel-cheesecake',
    name: '來發焦糖生起司',
    price: 160,
    tag: '招牌',
    description: '來發冠軍生起司搭配焦糖醬。',
    canHeat: false,
    soldOut: false
  },
  {
    id: 'ying-whisky-tiramisu',
    name: '台灣酒提拉米蘇',
    price: 170,
    tag: '人氣',
    description: '台灣噶瑪蘭威士忌／深焙提拉米蘇。',
    canHeat: false,
    soldOut: false
  },
  {
    id: 'ying-cinnamon-roll',
    name: '來發肉桂捲',
    price: 130,
    tag: '限量',
    description: '手做麵包口感肉桂捲不辛辣。',
    canHeat: true,
    soldOut: false
  },
  {
    id: 'ying-taro-mochi-donut',
    name: '日式牛奶芋泥麻糬甜甜圈',
    price: 160,
    tag: '限量',
    description: '日式製法，外表酥脆，內部芋泥麻糬。',
    canHeat: true,
    soldOut: false
  },
  {
    id: 'ying-curry-bread',
    name: '日式辣咖哩麵包',
    price: 160,
    tag: '微辣',
    description: '日式製法，外表酥脆，內部咖哩醬。',
    canHeat: true,
    soldOut: false
  }
];

export function getDefaultMenuItemsForStore(storeId) {
  const source = storeId === 'ying' ? YING_MENU_ITEMS : MENU_ITEMS;
  return source.map((it) => ({
    ...it,
    sizes: it.sizes ? it.sizes.map((s) => ({ ...s })) : undefined,
    temps: it.temps ? [...it.temps] : undefined,
    allowAddons: it.allowAddons ? [...it.allowAddons] : undefined,
    choices: it.choices ? [...it.choices] : undefined,
    soldOut: Boolean(it.soldOut)
  }));
}

export function getDessertPresetsForStore(storeId) {
  return storeId === 'ying' ? YING_DESSERT_PRESETS : DESSERT_PRESETS;
}

export function getDefaultRoastAvailability(storeId) {
  if (storeId === 'ying') {
    // 依門市菜單照片：預設開啟淺焙與中焙、深焙可由員工隨時開啟或關閉
    return { 淺焙: true, 中焙: true, 深焙: false };
  }
  return { 淺焙: true, 中焙: true, 深焙: true };
}
