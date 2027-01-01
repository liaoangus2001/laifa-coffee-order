import {
  CATEGORIES,
  ROAST_LEVELS,
  TEMP_LABELS,
  ICE_OPTIONS,
  SUGAR_OPTIONS,
  DRINK_ADDONS,
  DESSERT_HEAT_OPTIONS,
  getDrinkAddonPrice,
  isCoffeeItem
} from './menu-data.js';
import { STORES, getStoreFromUrl } from './stores.js';
import {
  placeCustomerOrder,
  fetchCustomerOrderSnapshot,
  subscribeCustomerOrderStatus,
  subscribeStoreMenu,
  getDefaultStoreMenu
} from './order-service.js';

const activeStore = getStoreFromUrl();
const STORE_ID = activeStore?.id || '';

const STORAGE_KEYS = {
  CART: `laifa_order_cart_v2_${STORE_ID}`,
  MY_ORDERS: `laifa_customer_orders_v2_${STORE_ID}`
};

const CUSTOMER_STATUS_TEXT = {
  pending: '等待櫃檯接單中',
  preparing: '咖啡師製作中',
  ready: '餐點已完成・請取餐',
  completed: '已取餐完成',
  cancelled: '訂單已取消',
  deleted: '此訂單已由門市移除'
};

const state = {
  store: activeStore,
  diningMode: 'dine-in', // 'dine-in' | 'takeout'
  tableNo: activeStore?.tables?.[0] || 'A1',
  customerName: '',
  activeCategory: 'all',
  searchQuery: '',
  storeMenu: getDefaultStoreMenu(STORE_ID || 'wall'),
  menuLoaded: false,
  cart: STORE_ID ? loadJSON(STORAGE_KEYS.CART, []) : [],
  myOrders: STORE_ID ? loadJSON(STORAGE_KEYS.MY_ORDERS, []) : [],
  modalItem: null,
  editingCartKey: null,
  modalQty: 1,
  lastReceipt: null,
  isSubmitting: false,
  unsubscribeStatus: null
};

const els = {
  storePickerScreen: document.getElementById('storePickerScreen'),
  storePickerGrid: document.getElementById('storePickerGrid'),
  appShell: document.getElementById('appShell'),
  brandTitle: document.getElementById('brandTitle'),
  brandSubtitle: document.getElementById('brandSubtitle'),
  switchBtns: document.querySelectorAll('.switch-btn'),
  takeoutDiscountPill: document.getElementById('takeoutDiscountPill'),
  tableField: document.getElementById('tableField'),
  tableSelect: document.getElementById('tableSelect'),
  customerField: document.getElementById('customerField'),
  customerName: document.getElementById('customerName'),
  diningNotice: document.getElementById('diningNotice'),
  discountPolicyNotice: document.getElementById('discountPolicyNotice'),
  categoryTabs: document.getElementById('categoryTabs'),
  searchInput: document.getElementById('searchInput'),
  searchClear: document.getElementById('searchClear'),
  menuContainer: document.getElementById('menuContainer'),
  orderPanel: document.getElementById('orderPanel'),
  panelMeta: document.getElementById('panelMeta'),
  cartList: document.getElementById('cartList'),
  clearCartBtn: document.getElementById('clearCartBtn'),
  subtotalAmount: document.getElementById('subtotalAmount'),
  takeoutDiscountRow: document.getElementById('takeoutDiscountRow'),
  takeoutDiscountAmount: document.getElementById('takeoutDiscountAmount'),
  totalAmount: document.getElementById('totalAmount'),
  minSpendHint: document.getElementById('minSpendHint'),
  orderNote: document.getElementById('orderNote'),
  submitOrderBtn: document.getElementById('submitOrderBtn'),
  mobileCartTrigger: document.getElementById('mobileCartTrigger'),
  mobileCartClose: document.getElementById('mobileCartClose'),
  mobileCartBackdrop: document.getElementById('mobileCartBackdrop'),
  mobileCartCount: document.getElementById('mobileCartCount'),
  mobileCartTotal: document.getElementById('mobileCartTotal'),
  customizeDialog: document.getElementById('customizeDialog'),
  customizeForm: document.getElementById('customizeForm'),
  customDialogCategory: document.getElementById('customDialogCategory'),
  customDialogTitle: document.getElementById('customDialogTitle'),
  customDialogDesc: document.getElementById('customDialogDesc'),
  customOptionsBody: document.getElementById('customOptionsBody'),
  itemNoteInput: document.getElementById('itemNoteInput'),
  modalQtyMinus: document.getElementById('modalQtyMinus'),
  modalQtyValue: document.getElementById('modalQtyValue'),
  modalQtyPlus: document.getElementById('modalQtyPlus'),
  modalConfirmBtn: document.getElementById('modalConfirmBtn'),
  receiptDialog: document.getElementById('receiptDialog'),
  receiptContent: document.getElementById('receiptContent'),
  copyReceiptBtn: document.getElementById('copyReceiptBtn'),
  printReceiptBtn: document.getElementById('printReceiptBtn'),
  newOrderBtn: document.getElementById('newOrderBtn'),
  historyBtn: document.getElementById('historyBtn'),
  historyCount: document.getElementById('historyCount'),
  historyDialog: document.getElementById('historyDialog'),
  historyList: document.getElementById('historyList'),
  clearHistoryBtn: document.getElementById('clearHistoryBtn'),
  toast: document.getElementById('toast')
};

let toastTimer = null;

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveCart() {
  try {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(state.cart));
  } catch {
    // 忽略隱私模式或儲存空間限制
  }
}

function saveMyOrders() {
  try {
    localStorage.setItem(STORAGE_KEYS.MY_ORDERS, JSON.stringify(state.myOrders.slice(0, 20)));
  } catch {
    // 忽略儲存空間限制
  }
}

function formatPrice(num) {
  return `$${Math.max(0, num)}`;
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, 2000);
}

function getCategoryName(categoryId) {
  return CATEGORIES.find((c) => c.id === categoryId)?.name ?? '';
}

function getAllMenuItems() {
  return state.storeMenu.items || [];
}

function getMenuItem(itemId) {
  return getAllMenuItems().find((item) => item.id === itemId);
}

function getStoreTakeoutDiscount() {
  return Number(state.store?.takeoutDrinkDiscount ?? 20);
}

function getAvailableRoastLevels() {
  const avail = state.storeMenu.roastAvailability || { 淺焙: true, 中焙: true, 深焙: true };
  return ROAST_LEVELS.filter((r) => avail[r] !== false);
}

const POUR_OVER_COUNTER_VALUE = '__counter__';
const POUR_OVER_COUNTER_LABEL = '下單後至櫃檯確認豆款';

function isPourOverItem(item) {
  return Boolean(item && (item.category === 'pour-over' || item.isPourOver));
}

function getAvailablePourOverBeans() {
  return (state.storeMenu.pourOverBeans || []).filter((b) => !b.soldOut && b.name);
}

function findPourOverBean(beanId) {
  return (state.storeMenu.pourOverBeans || []).find((b) => b.id === beanId) || null;
}

function getItemBasePrice(item, sizeLabel = '', beanId = '') {
  if (beanId && beanId !== POUR_OVER_COUNTER_VALUE) {
    const bean = findPourOverBean(beanId);
    if (bean && Number(bean.price) > 0) {
      return Number(bean.price);
    }
  }
  if (Array.isArray(item.sizes) && item.sizes.length) {
    const matched = item.sizes.find((s) => s.label === sizeLabel) || item.sizes[0];
    return Number(matched.price) || 0;
  }
  return Number(item.price) || 0;
}

function getUnitDisplayPrice(item, sizeLabel = '', beanId = '') {
  const base = getItemBasePrice(item, sizeLabel, beanId);
  const takeoutOff = getStoreTakeoutDiscount();
  if (state.diningMode === 'takeout' && item.isDrink && takeoutOff > 0) {
    return Math.max(0, base - takeoutOff);
  }
  return base;
}

function buildCartKey(itemId, options, note) {
  const addonsKey = [...(options.addons || [])].sort().join(',');
  return [
    itemId,
    options.size || '',
    options.beanId || '',
    options.roast || '',
    options.choice || '',
    options.temp || '',
    options.ice || '',
    options.sugar || '',
    options.heat || '',
    addonsKey,
    (note || '').trim()
  ].join('|');
}

function getDefaultOptions(item) {
  const opts = {};
  if (Array.isArray(item.sizes) && item.sizes.length) {
    opts.size = item.sizes[0].label;
  }
  if (Array.isArray(item.choices) && item.choices.length) {
    opts.choice = item.choices[0];
  }
  if (item.isDrink) {
    if (isPourOverItem(item)) {
      opts.beanId = POUR_OVER_COUNTER_VALUE;
      opts.beanLabel = POUR_OVER_COUNTER_LABEL;
    }
    if (state.store?.supportsRoastLevel && item.roastSelectable) {
      const roasts = getAvailableRoastLevels();
      opts.roast = roasts[0] || '';
    }
    const temp = item.defaultTemp || item.temps?.[0] || 'iced';
    opts.temp = temp;
    opts.ice =
      temp === 'iced'
        ? item.iceAdjustable !== false
          ? '少冰'
          : item.fixedIceLabel || '固定冰量'
        : '';
    // 全門市規則：所有咖啡皆不可調整甜度
    if (!isCoffeeItem(item) && item.sugarMode && item.sugarMode !== 'none') {
      opts.sugar =
        item.sugarMode === 'fixed'
          ? item.fixedSugarLabel || '甜度固定'
          : item.defaultSugar || '無糖';
    } else {
      opts.sugar = '';
    }
    opts.addons = [];
    return opts;
  }
  if (item.category === 'dessert') {
    opts.heat = item.canHeat ? item.defaultHeat || '微烤加熱' : '';
  }
  return opts;
}

function formatOptionsSummary(item, options) {
  const parts = [];
  if (options.beanLabel) parts.push(options.beanLabel);
  if (options.size) parts.push(options.size);
  if (options.roast && (!options.beanId || options.beanId === POUR_OVER_COUNTER_VALUE)) {
    parts.push(options.roast);
  }
  if (options.choice) parts.push(options.choice);
  if (item.isDrink) {
    if (options.temp) parts.push(TEMP_LABELS[options.temp] || options.temp);
    if (options.temp === 'iced' && options.ice) parts.push(options.ice);
    if (options.sugar && !isCoffeeItem(item)) parts.push(options.sugar);
    if (options.addons?.length) {
      const addonNames = options.addons
        .map((id) => DRINK_ADDONS.find((a) => a.id === id)?.label)
        .filter(Boolean);
      parts.push(...addonNames);
    }
  } else if (options.heat) {
    parts.push(options.heat);
  }
  return parts.join('・');
}

function getAddonsTotal(addons = []) {
  return addons.reduce((sum, id) => sum + getDrinkAddonPrice(id, state.store), 0);
}

function calculateTotals() {
  const takeoutOff = getStoreTakeoutDiscount();
  let subtotal = 0;
  let takeoutDiscount = 0;
  let totalQty = 0;
  let drinkQty = 0;

  for (const entry of state.cart) {
    const item = getMenuItem(entry.itemId);
    if (!item) continue;
    const unitBase =
      getItemBasePrice(item, entry.options.size, entry.options.beanId) +
      getAddonsTotal(entry.options.addons);
    subtotal += unitBase * entry.qty;
    totalQty += entry.qty;
    if (item.isDrink) {
      drinkQty += entry.qty;
      if (state.diningMode === 'takeout' && takeoutOff > 0) {
        takeoutDiscount += takeoutOff * entry.qty;
      }
    }
  }

  const total = Math.max(0, subtotal - takeoutDiscount);
  return { subtotal, takeoutDiscount, memberDiscount: 0, total, totalQty, drinkQty };
}

/* ==========================================================================
   渲染：分類頁籤與菜單列表
   ========================================================================== */

function getVisibleCategories() {
  const allItems = getAllMenuItems();
  return CATEGORIES.filter((cat) => {
    if (cat.id === 'all' || cat.id === 'dessert') return true;
    return allItems.some((item) => item.category === cat.id);
  });
}

function renderCategoryTabs() {
  els.categoryTabs.innerHTML = '';
  const visibleCats = getVisibleCategories();
  if (!visibleCats.some((c) => c.id === state.activeCategory)) {
    state.activeCategory = 'all';
  }
  for (const cat of visibleCats) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `category-tab${state.activeCategory === cat.id ? ' is-active' : ''}`;
    btn.textContent = cat.name;
    btn.setAttribute('aria-pressed', String(state.activeCategory === cat.id));
    btn.addEventListener('click', () => {
      state.activeCategory = cat.id;
      renderCategoryTabs();
      renderMenu();
    });
    els.categoryTabs.appendChild(btn);
  }
}

function filterItems() {
  const q = state.searchQuery.trim().toLowerCase();
  return getAllMenuItems().filter((item) => {
    if (q) {
      const haystack = `${item.name} ${item.description} ${item.tag} ${getCategoryName(item.category)}`.toLowerCase();
      return haystack.includes(q);
    }
    return state.activeCategory === 'all' || item.category === state.activeCategory;
  });
}

function buildSpecLine(item) {
  const parts = [];
  if (item.isDrink) {
    parts.push((item.temps || ['hot', 'iced']).map((t) => TEMP_LABELS[t]).join('／'));
    if (state.store?.supportsRoastLevel && item.roastSelectable) {
      const roasts = getAvailableRoastLevels();
      parts.push(roasts.length ? `可選：${roasts.join('／')}` : '焙度依現場');
    }
    if (Array.isArray(item.sizes) && item.sizes.length) {
      parts.push(item.sizes.map((s) => s.label).join('／'));
    }
    if (isCoffeeItem(item)) {
      parts.push('無調糖');
    } else if (item.sugarMode === 'fixed') {
      parts.push(item.fixedSugarLabel || '甜度固定');
    } else if (item.sugarMode === 'adjustable') {
      parts.push('甜度可調');
    }
    return parts.join('・');
  }
  if (item.category === 'food') {
    return item.choices?.length ? `口味：${item.choices.join('／')}` : '現點現做熱食';
  }
  return item.canHeat ? '每日限量・可微烤加熱' : '每日限量・冷藏供應';
}

function renderMenu() {
  const filtered = filterItems();
  const isSearching = Boolean(state.searchQuery.trim());
  els.menuContainer.innerHTML = '';

  if (isSearching && filtered.length === 0) {
    els.menuContainer.innerHTML = `
      <div class="empty-menu">
        <p>找不到符合「${escapeHtml(state.searchQuery)}」的品項</p>
        <p>可嘗試搜尋：拿鐵、西西里、抹茶、黑糖、淺焙</p>
      </div>
    `;
    return;
  }

  const groupsToShow =
    isSearching || state.activeCategory === 'all'
      ? CATEGORIES.filter((c) => c.id !== 'all')
      : CATEGORIES.filter((c) => c.id === state.activeCategory);

  for (const group of groupsToShow) {
    const items = filtered.filter((item) => item.category === group.id);
    const isDessertGroup = group.id === 'dessert';
    const isPourOverGroup = group.id === 'pour-over';

    // 非甜點分類無品項時跳過；甜點分類於非搜尋狀態一律顯示白板區塊
    if (items.length === 0 && (!isDessertGroup || isSearching)) continue;

    const section = document.createElement('section');
    section.className = 'menu-group';

    const subtitleText = isDessertGroup
      ? state.storeMenu.updatedAt
        ? `依今日櫃檯小白板供應・更新於 ${state.storeMenu.updatedAt}`
        : '依當日櫃檯現場小白板供應為準'
      : isPourOverGroup
        ? '請先至櫃檯詢問今日豆單，或下單後至櫃檯確認風味'
        : group.subtitle;

    const heading = document.createElement('div');
    heading.className = 'group-heading';
    heading.innerHTML = `
      <h2 class="group-title">${escapeHtml(group.name)}</h2>
      <span class="group-subtitle">${escapeHtml(subtitleText)}</span>
    `;
    section.appendChild(heading);

    if (isPourOverGroup && !isSearching) {
      const poBanner = document.createElement('div');
      poBanner.className = 'whiteboard-banner';
      poBanner.textContent = state.storeMenu.pourOverNote
        ? `手沖提醒：請先至櫃檯詢問今日豆款，或下單後至櫃檯確認｜${state.storeMenu.pourOverNote}`
        : '手沖提醒：手沖豆單依現場烘焙供應，請先至櫃檯詢問今日有什麼豆款，或直接下單後至櫃檯確認風味。';
      section.appendChild(poBanner);

      const beans = state.storeMenu.pourOverBeans || [];
      if (beans.length > 0) {
        const boardBox = document.createElement('div');
        boardBox.className = 'pourover-board-box';
        boardBox.innerHTML = `
          <div class="pourover-board-title">
            <span>今日手沖名單（共 ${beans.filter((b) => !b.soldOut).length} 款供應中）</span>
            <span class="group-subtitle">點選下方手沖品項即可挑選或至櫃檯確認</span>
          </div>
          <ul class="pourover-bean-list">
            ${beans
              .map(
                (b) => `
                <li class="pourover-bean-item${b.soldOut ? ' is-sold-out' : ''}">
                  <div class="pourover-bean-head">
                    <span>${escapeHtml(b.name)}${b.roast ? `（${escapeHtml(b.roast)}）` : ''}</span>
                    <span class="price-num">${b.soldOut ? '已售完' : b.price > 0 ? formatPrice(b.price) : '依現場價'}</span>
                  </div>
                  ${b.note ? `<span class="pourover-bean-note">${escapeHtml(b.note)}</span>` : ''}
                </li>
              `
              )
              .join('')}
          </ul>
        `;
        section.appendChild(boardBox);
      }
    }

    if (isDessertGroup && state.storeMenu.dessertNote) {
      const banner = document.createElement('div');
      banner.className = 'whiteboard-banner';
      banner.textContent = `今日白板公告：${state.storeMenu.dessertNote}`;
      section.appendChild(banner);
    }

    if (isDessertGroup && items.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'whiteboard-empty';
      emptyBox.innerHTML = state.menuLoaded
        ? `<p>今日手作甜點以櫃檯現場小白板公告為準</p><p>目前尚未上架線上甜點品項，歡迎直接洽詢門市人員</p>`
        : `<p>正在讀取今日櫃檯甜點小白板...</p>`;
      section.appendChild(emptyBox);
    } else {
      const grid = document.createElement('div');
      grid.className = 'menu-grid';
      for (const item of items) {
        grid.appendChild(createMenuCard(item));
      }
      section.appendChild(grid);
    }

    els.menuContainer.appendChild(section);
  }
}

function createMenuCard(item) {
  const card = document.createElement('article');
  card.className = `menu-card${item.soldOut ? ' is-sold-out' : ''}`;

  const hasSizes = Array.isArray(item.sizes) && item.sizes.length > 1;
  const displayPrice = getUnitDisplayPrice(item);
  const takeoutOff = getStoreTakeoutDiscount();
  const showDiscounted = state.diningMode === 'takeout' && item.isDrink && takeoutOff > 0;
  const tagClass = item.tag === '招牌' || item.tag === '人氣' || item.tag === '限量' ? 'item-tag' : 'item-tag item-tag--subtle';
  const needsCustomize = Boolean(item.isDrink || item.canHeat || item.choices?.length || hasSizes);

  const actionsHtml = item.soldOut
    ? '<span class="sold-out-pill">今日售完</span>'
    : `
      ${!needsCustomize ? '<button type="button" class="quick-add-btn" data-action="quick">＋直接加</button>' : ''}
      <button type="button" class="add-btn" data-action="customize">${needsCustomize ? '選擇規格' : '備註／數量'}</button>
    `;

  const priceHtml = hasSizes
    ? `<span class="card-price price-num">${formatPrice(getUnitDisplayPrice(item, item.sizes[0].label))}～${formatPrice(getUnitDisplayPrice(item, item.sizes[item.sizes.length - 1].label))}</span>`
    : `${showDiscounted ? `<span class="card-price-orig price-num">${formatPrice(item.price)}</span>` : ''}<span class="card-price price-num">${formatPrice(displayPrice)}</span>`;

  card.innerHTML = `
    <div>
      <div class="card-top">
        <div class="card-title-wrap">
          <h3 class="card-title">${escapeHtml(item.name)}</h3>
          ${item.tag ? `<span class="${tagClass}">${escapeHtml(item.tag)}</span>` : ''}
        </div>
        <div class="card-price-block">
          ${priceHtml}
        </div>
      </div>
      <p class="card-desc">${escapeHtml(item.description)}</p>
    </div>
    <div class="card-bottom">
      <span class="card-specs">${escapeHtml(buildSpecLine(item))}</span>
      <div class="card-actions">${actionsHtml}</div>
    </div>
  `;

  if (!item.soldOut) {
    card.querySelector('[data-action="customize"]')?.addEventListener('click', () => {
      openCustomizeDialog(item);
    });

    const quickBtn = card.querySelector('[data-action="quick"]');
    if (quickBtn) {
      quickBtn.addEventListener('click', () => {
        addOrUpdateCartItem(item, getDefaultOptions(item), '', 1);
        showToast(`已加入「${item.name}」`);
      });
    }
  }

  return card;
}

/* ==========================================================================
   渲染：點餐單與金額計算
   ========================================================================== */

function renderHeaderMeta() {
  const takeoutOff = getStoreTakeoutDiscount();
  els.takeoutDiscountPill.classList.toggle('is-hidden', takeoutOff <= 0);
  if (takeoutOff > 0) {
    els.takeoutDiscountPill.textContent = `飲品折 ${takeoutOff}`;
  }
  els.discountPolicyNotice.textContent =
    state.store?.discountPolicy?.noticeText || '來發會員優惠由門市人員核對認定';

  if (state.diningMode === 'dine-in') {
    els.tableField.classList.remove('is-hidden');
    els.customerField.classList.add('is-hidden');
    els.diningNotice.textContent =
      state.store?.diningNoticeOverride ||
      '內用低消為每人一杯飲品，不收服務費；每日甜點依櫃檯現場小白板供應為準。';
    els.panelMeta.textContent = `內用・桌號 ${state.tableNo}`;
  } else {
    els.tableField.classList.add('is-hidden');
    els.customerField.classList.remove('is-hidden');
    els.diningNotice.textContent =
      takeoutOff > 0
        ? `外帶模式：飲品每杯自動折抵 ${takeoutOff} 元，現場叫號取餐；每日甜點依現場小白板為準。`
        : state.store?.diningNoticeOverride || '外帶模式：現場叫號取餐；每日甜點依現場小白板為準。';
    const who = state.customerName.trim() ? `・${state.customerName.trim()}` : '';
    els.panelMeta.textContent = `外帶${who}`;
  }
}

function renderCart() {
  renderHeaderMeta();
  const totals = calculateTotals();

  els.cartList.innerHTML = '';
  if (state.cart.length === 0) {
    els.cartList.innerHTML = `
      <div class="cart-empty">
        <p>尚未點選品項</p>
        <p>請從左側菜單選擇咖啡或手作甜點</p>
      </div>
    `;
  } else {
    for (const entry of state.cart) {
      const item = getMenuItem(entry.itemId);
      if (!item) continue;

      const unitBase =
        getItemBasePrice(item, entry.options.size, entry.options.beanId) +
        getAddonsTotal(entry.options.addons);
      const lineBaseTotal = unitBase * entry.qty;
      const specText = formatOptionsSummary(item, entry.options);

      const row = document.createElement('div');
      row.className = 'cart-item';
      row.innerHTML = `
        <div class="cart-item-head">
          <h3 class="cart-item-name">${escapeHtml(item.name)}</h3>
          <span class="cart-item-subtotal price-num">${formatPrice(lineBaseTotal)}</span>
        </div>
        ${specText ? `<p class="cart-item-meta">${escapeHtml(specText)}</p>` : ''}
        ${entry.note ? `<p class="cart-item-note">備註：${escapeHtml(entry.note)}</p>` : ''}
        <div class="cart-item-controls">
          <div class="cart-edit-links">
            <button type="button" class="cart-mini-btn" data-edit>修改</button>
            <button type="button" class="cart-mini-btn cart-mini-btn--danger" data-remove>移除</button>
          </div>
          <div class="qty-stepper">
            <button type="button" class="qty-btn" data-minus aria-label="減少數量">－</button>
            <span class="qty-value">${entry.qty}</span>
            <button type="button" class="qty-btn" data-plus aria-label="增加數量">＋</button>
          </div>
        </div>
      `;

      row.querySelector('[data-edit]').addEventListener('click', () => openCustomizeDialog(item, entry));
      row.querySelector('[data-remove]').addEventListener('click', () => removeCartItem(entry.key));
      row.querySelector('[data-minus]').addEventListener('click', () => updateCartQty(entry.key, -1));
      row.querySelector('[data-plus]').addEventListener('click', () => updateCartQty(entry.key, 1));

      els.cartList.appendChild(row);
    }
  }

  els.subtotalAmount.textContent = formatPrice(totals.subtotal);

  if (totals.takeoutDiscount > 0) {
    els.takeoutDiscountRow.classList.remove('is-hidden');
    els.takeoutDiscountAmount.textContent = `-${formatPrice(totals.takeoutDiscount)}`;
  } else {
    els.takeoutDiscountRow.classList.add('is-hidden');
  }

  els.totalAmount.textContent = formatPrice(totals.total);
  els.mobileCartCount.textContent = String(totals.totalQty);
  els.mobileCartTotal.textContent = formatPrice(totals.total);

  // 內用低消溫馨提醒（僅點甜點、尚未點飲品時提示）
  if (state.diningMode === 'dine-in' && totals.totalQty > 0 && totals.drinkQty === 0) {
    els.minSpendHint.textContent = '溫馨提醒：內用低消為每人一杯飲品，建議再加點一杯咖啡或茶飲。';
    els.minSpendHint.classList.remove('is-hidden');
  } else {
    els.minSpendHint.classList.add('is-hidden');
  }

  const isEmpty = state.cart.length === 0;
  els.clearCartBtn.disabled = isEmpty;
  els.submitOrderBtn.disabled = isEmpty || state.isSubmitting;
  els.historyCount.textContent = String(state.myOrders.length);
  els.historyBtn.classList.toggle('is-hidden', state.myOrders.length === 0);
}

function addOrUpdateCartItem(item, options, note, qty, editingKey = null) {
  const cleanNote = note.trim();
  const newKey = buildCartKey(item.id, options, cleanNote);

  if (editingKey) {
    const oldIdx = state.cart.findIndex((entry) => entry.key === editingKey);
    if (oldIdx !== -1) {
      state.cart.splice(oldIdx, 1);
    }
  }

  const existing = state.cart.find((entry) => entry.key === newKey);
  if (existing) {
    existing.qty += qty;
  } else {
    state.cart.push({
      key: newKey,
      itemId: item.id,
      options,
      note: cleanNote,
      qty
    });
  }

  saveCart();
  renderCart();
}

function updateCartQty(key, delta) {
  const idx = state.cart.findIndex((entry) => entry.key === key);
  if (idx === -1) return;
  state.cart[idx].qty += delta;
  if (state.cart[idx].qty <= 0) {
    state.cart.splice(idx, 1);
  }
  saveCart();
  renderCart();
}

function removeCartItem(key) {
  state.cart = state.cart.filter((entry) => entry.key !== key);
  saveCart();
  renderCart();
}

/* ==========================================================================
   品項客製化 Dialog
   ========================================================================== */

function openCustomizeDialog(item, existingEntry = null) {
  state.modalItem = item;
  state.editingCartKey = existingEntry ? existingEntry.key : null;
  state.modalQty = existingEntry ? existingEntry.qty : 1;

  const initialOptions = existingEntry ? existingEntry.options : getDefaultOptions(item);

  els.customDialogCategory.textContent = getCategoryName(item.category);
  els.customDialogTitle.textContent = item.name;
  els.customDialogDesc.textContent = item.description;
  els.itemNoteInput.value = existingEntry ? existingEntry.note : '';
  els.modalQtyValue.textContent = String(state.modalQty);

  renderCustomizeOptions(item, initialOptions);
  updateModalPriceButton();
  els.customizeDialog.showModal();
}

function renderCustomizeOptions(item, opts) {
  const body = els.customOptionsBody;
  body.innerHTML = '';

  // 0. 容量／尺寸選擇（如 300cc / 480cc）
  if (Array.isArray(item.sizes) && item.sizes.length) {
    body.appendChild(
      createRadioGroup(
        'size',
        '容量尺寸',
        '必選',
        item.sizes.map((s) => ({
          value: s.label,
          label: `${s.label}（${formatPrice(getUnitDisplayPrice(item, s.label))}）`
        })),
        opts.size || item.sizes[0].label
      )
    );
  }

  // 0.5 餐點口味選擇（如 豬肉 / 全素）
  if (Array.isArray(item.choices) && item.choices.length) {
    body.appendChild(
      createRadioGroup(
        'choice',
        item.choicesLabel || '口味選擇',
        '必選',
        item.choices.map((c) => ({ value: c, label: c })),
        opts.choice || item.choices[0]
      )
    );
  }

  if (item.isDrink) {
    // 0.7 手沖單品豆款選擇（永遠提供「下單後至櫃檯確認豆款」，並同步顯示今日手沖名單）
    if (isPourOverItem(item)) {
      const beans = getAvailablePourOverBeans();
      const beanChoices = [
        { value: POUR_OVER_COUNTER_VALUE, label: POUR_OVER_COUNTER_LABEL },
        ...beans.map((b) => {
          const priceNote = b.price > 0 ? `・${formatPrice(getUnitDisplayPrice(item, '', b.id))}` : '';
          const roastNote = b.roast ? `（${b.roast}）` : '';
          return { value: b.id, label: `${b.name}${roastNote}${priceNote}` };
        })
      ];
      const selectedBean =
        opts.beanId && beanChoices.some((c) => c.value === opts.beanId)
          ? opts.beanId
          : POUR_OVER_COUNTER_VALUE;
      body.appendChild(
        createRadioGroup(
          'beanId',
          '今日手沖豆款',
          beans.length ? '可先選豆或至櫃檯確認' : '請先詢問櫃檯或下單後至櫃檯確認',
          beanChoices,
          selectedBean
        )
      );
    }

    // 0.8 咖啡豆烘焙度選擇（來發咖啡鶯專屬，依員工端開關動態顯示可用焙度）
    if (state.store?.supportsRoastLevel && item.roastSelectable) {
      const availRoasts = getAvailableRoastLevels();
      const unavailableRoasts = ROAST_LEVELS.filter((r) => !availRoasts.includes(r));
      const hint = unavailableRoasts.length
        ? `今日無供應：${unavailableRoasts.join('、')}`
        : '必選';
      if (availRoasts.length > 0) {
        const defaultRoast = availRoasts.includes(opts.roast) ? opts.roast : availRoasts[0];
        body.appendChild(
          createRadioGroup(
            'roast',
            '咖啡豆烘焙度',
            hint,
            availRoasts.map((r) => ({ value: r, label: r })),
            defaultRoast
          )
        );
      } else {
        body.appendChild(
          createRadioGroup(
            'roast',
            '咖啡豆烘焙度',
            '今日豆單由現場調配',
            [{ value: '現場調配焙度', label: '現場調配焙度' }],
            '現場調配焙度'
          )
        );
      }
    }

    // 1. 冷熱選擇
    const temps = item.temps?.length ? item.temps : ['hot', 'iced'];
    body.appendChild(
      createRadioGroup(
        'temp',
        '溫度',
        temps.length === 1 ? '此品項溫度固定' : '必選',
        temps.map((t) => ({ value: t, label: TEMP_LABELS[t] })),
        opts.temp
      )
    );

    // 2. 冰量選擇（全門市統一僅提供：正常冰／少冰／去冰）
    const iceFieldset = createRadioGroup(
      'ice',
      '冰量',
      item.iceAdjustable !== false ? '必選' : '固定比例',
      item.iceAdjustable !== false
        ? ICE_OPTIONS.map((v) => ({ value: v, label: v }))
        : [{ value: item.fixedIceLabel || '固定冰量', label: item.fixedIceLabel || '固定冰量' }],
      item.iceAdjustable !== false
        ? ICE_OPTIONS.includes(opts.ice)
          ? opts.ice
          : '少冰'
        : item.fixedIceLabel || '固定冰量'
    );
    iceFieldset.id = 'iceOptionGroup';
    if (opts.temp !== 'iced') {
      iceFieldset.classList.add('is-hidden');
    }
    body.appendChild(iceFieldset);

    // 3. 甜度選擇（全門市規則：所有咖啡皆不可調整甜度，不顯示甜度選項）
    if (!isCoffeeItem(item) && item.sugarMode && item.sugarMode !== 'none') {
      const sugarList =
        item.sugarMode === 'fixed'
          ? [{ value: item.fixedSugarLabel || '甜度固定', label: item.fixedSugarLabel || '甜度固定' }]
          : SUGAR_OPTIONS.map((v) => ({ value: v, label: v }));
      body.appendChild(
        createRadioGroup(
          'sugar',
          '甜度',
          item.sugarMode === 'fixed' ? '此品項甜度固定' : '必選',
          sugarList,
          opts.sugar || sugarList[0].value
        )
      );
    }

    // 4. 加選項目（換燕麥奶依各店定價：鶯店 +$30、其餘四店 +$20）
    if (item.allowAddons?.length) {
      const addonFieldset = document.createElement('fieldset');
      addonFieldset.className = 'option-group';
      addonFieldset.innerHTML = `
        <legend class="option-group-label">
          <span>加選調整</span>
          <span class="option-group-hint">可複選</span>
        </legend>
      `;
      const pills = document.createElement('div');
      pills.className = 'option-pills';
      for (const addonId of item.allowAddons) {
        const addon = DRINK_ADDONS.find((a) => a.id === addonId);
        if (!addon) continue;
        const addonPrice = getDrinkAddonPrice(addon.id, state.store);
        const checked = opts.addons?.includes(addon.id) ? 'checked' : '';
        const label = document.createElement('label');
        label.className = 'option-pill';
        label.innerHTML = `
          <input type="checkbox" name="addons" value="${addon.id}" ${checked} />
          <span>${escapeHtml(addon.label)} +$${addonPrice}</span>
        `;
        pills.appendChild(label);
      }
      addonFieldset.appendChild(pills);
      body.appendChild(addonFieldset);
    }
  } else if (item.category === 'dessert' && item.canHeat) {
    body.appendChild(
      createRadioGroup(
        'heat',
        '出餐方式',
        '肉桂捲推薦微烤加熱',
        DESSERT_HEAT_OPTIONS.map((v) => ({ value: v, label: v })),
        opts.heat || '微烤加熱'
      )
    );
  }

  // 監聽溫度、尺寸與加選變動
  body.onchange = (e) => {
    if (e.target.name === 'temp') {
      const iceGroup = document.getElementById('iceOptionGroup');
      if (iceGroup) {
        iceGroup.classList.toggle('is-hidden', e.target.value !== 'iced');
      }
    }
    updateModalPriceButton();
  };
}

function createRadioGroup(name, title, hint, choices, selectedValue) {
  const fieldset = document.createElement('fieldset');
  fieldset.className = 'option-group';
  fieldset.innerHTML = `
    <legend class="option-group-label">
      <span>${escapeHtml(title)}</span>
      <span class="option-group-hint">${escapeHtml(hint)}</span>
    </legend>
  `;
  const pills = document.createElement('div');
  pills.className = 'option-pills';

  choices.forEach((choice, idx) => {
    const isChecked = choice.value === selectedValue || (!selectedValue && idx === 0);
    const label = document.createElement('label');
    label.className = 'option-pill';
    label.innerHTML = `
      <input type="radio" name="${name}" value="${escapeHtml(choice.value)}" ${isChecked ? 'checked' : ''} />
      <span>${escapeHtml(choice.label)}</span>
    `;
    pills.appendChild(label);
  });

  fieldset.appendChild(pills);
  return fieldset;
}

function readModalOptions() {
  const item = state.modalItem;
  const formData = new FormData(els.customizeForm);
  const size = Array.isArray(item.sizes) && item.sizes.length ? (formData.get('size') || item.sizes[0].label) : '';
  const choice =
    Array.isArray(item.choices) && item.choices.length ? (formData.get('choice') || item.choices[0]) : '';

  if (item.isDrink) {
    let beanId = '';
    let beanLabel = '';
    if (isPourOverItem(item)) {
      beanId = formData.get('beanId') || POUR_OVER_COUNTER_VALUE;
      if (beanId === POUR_OVER_COUNTER_VALUE) {
        beanLabel = POUR_OVER_COUNTER_LABEL;
      } else {
        const b = findPourOverBean(beanId);
        beanLabel = b ? `${b.name}${b.roast ? `（${b.roast}）` : ''}` : POUR_OVER_COUNTER_LABEL;
      }
    }
    const roast =
      state.store?.supportsRoastLevel && item.roastSelectable ? (formData.get('roast') || '') : '';
    const temp = formData.get('temp') || item.defaultTemp || item.temps?.[0] || 'iced';
    const ice = temp === 'iced' ? (formData.get('ice') || '少冰') : '';
    const sugar =
      !isCoffeeItem(item) && item.sugarMode && item.sugarMode !== 'none'
        ? (formData.get('sugar') || item.defaultSugar || item.fixedSugarLabel || '')
        : '';
    const addons = formData.getAll('addons');
    return { size, beanId, beanLabel, roast, choice, temp, ice, sugar, addons };
  }
  return {
    size,
    choice,
    heat: item.category === 'dessert' && item.canHeat ? (formData.get('heat') || '微烤加熱') : ''
  };
}

function updateModalPriceButton() {
  if (!state.modalItem) return;
  const opts = readModalOptions();
  const unitPrice =
    getUnitDisplayPrice(state.modalItem, opts.size, opts.beanId) + getAddonsTotal(opts.addons);
  const sum = unitPrice * state.modalQty;
  const actionLabel = state.editingCartKey ? '更新點餐項目' : '加入點餐單';
  els.modalConfirmBtn.textContent = `${actionLabel}・${formatPrice(sum)}`;
}

/* ==========================================================================
   送出訂單至伺服器與即時取餐狀態
   ========================================================================== */

async function submitOrder() {
  if (state.cart.length === 0 || state.isSubmitting) return;

  // 送出前再次檢查點餐單內是否有已下架或售完的白板甜點
  for (const entry of state.cart) {
    const item = getMenuItem(entry.itemId);
    if (!item || item.soldOut) {
      showToast(`「${item?.name || '部分甜點'}」已售完或下架，請先移除後再送出`);
      return;
    }
  }

  state.isSubmitting = true;
  els.submitOrderBtn.disabled = true;
  els.submitOrderBtn.textContent = '送出訂單中...';

  const totals = calculateTotals();
  const diningLabel =
    state.diningMode === 'dine-in'
      ? `內用（桌號 ${state.tableNo}）`
      : `外帶${state.customerName.trim() ? `（${state.customerName.trim()}）` : ''}`;

  const payload = {
    diningMode: state.diningMode,
    tableNo: state.tableNo,
    customerName: state.customerName.trim(),
    diningLabel,
    isMember: false,
    note: els.orderNote.value.trim(),
    totals,
    items: state.cart.map((entry) => {
      const item = getMenuItem(entry.itemId);
      const unitPrice =
        getItemBasePrice(item, entry.options.size, entry.options.beanId) +
        getAddonsTotal(entry.options.addons);
      return {
        itemId: entry.itemId,
        name: item.name,
        isDrink: Boolean(item.isDrink),
        size: entry.options.size || '',
        qty: entry.qty,
        addons: entry.options.addons || [],
        spec: formatOptionsSummary(item, entry.options),
        note: entry.note,
        unitPrice,
        lineTotal: unitPrice * entry.qty
      };
    })
  };

  try {
    const data = await placeCustomerOrder(STORE_ID, payload);

    const receipt = {
      orderNo: data.orderNo,
      docId: data.docId || '',
      receiptToken: data.receiptToken || '',
      timeStr: data.createdAt,
      status: data.status,
      diningMode: data.diningMode,
      diningLabel: data.diningLabel,
      isMember: Boolean(data.isMember),
      note: data.note,
      items: data.items,
      totals: data.totals
    };

    state.lastReceipt = receipt;
    state.myOrders.unshift(receipt);
    state.cart = [];
    els.orderNote.value = '';
    saveCart();
    saveMyOrders();

    closeMobileCart();
    renderCart();
    renderReceipt(receipt);
    els.receiptDialog.showModal();
    await startReceiptStatusWatch(receipt);
  } catch (err) {
    showToast(err.message || '無法連線至櫃檯，請稍後再試');
  } finally {
    state.isSubmitting = false;
    els.submitOrderBtn.textContent = '確認送出點餐';
    renderCart();
  }
}

function applyLatestOrderToLocal(target, latest) {
  if (!latest) return false;
  let changed = false;
  if (latest.deleted && target.status !== 'deleted') {
    target.status = 'deleted';
    return true;
  }
  if (latest.status && latest.status !== target.status) {
    target.status = latest.status;
    changed = true;
  }
  if (latest.diningLabel && latest.diningLabel !== target.diningLabel) {
    target.diningLabel = latest.diningLabel;
    changed = true;
  }
  if (typeof latest.isMember === 'boolean' && latest.isMember !== target.isMember) {
    target.isMember = latest.isMember;
    changed = true;
  }
  if (Array.isArray(latest.items) && JSON.stringify(latest.items) !== JSON.stringify(target.items)) {
    target.items = latest.items;
    changed = true;
  }
  if (latest.note !== undefined && latest.note !== target.note) {
    target.note = latest.note;
    changed = true;
  }
  if (latest.totals && JSON.stringify(latest.totals) !== JSON.stringify(target.totals)) {
    target.totals = latest.totals;
    changed = true;
  }
  return changed;
}

async function refreshSingleOrderStatus(order) {
  const latest = await fetchCustomerOrderSnapshot(STORE_ID, order);
  applyLatestOrderToLocal(order, latest);
  return order;
}

async function startReceiptStatusWatch(receipt) {
  stopStatusPolling();
  state.unsubscribeStatus = await subscribeCustomerOrderStatus(STORE_ID, receipt, (latest) => {
    if (applyLatestOrderToLocal(receipt, latest)) {
      saveMyOrders();
      if (els.receiptDialog.open && state.lastReceipt?.orderNo === receipt.orderNo) {
        renderReceipt(receipt);
      }
      if (els.historyDialog.open) {
        renderHistoryDialog();
      }
    }
  });
}

function startHistoryStatusPolling() {
  stopStatusPolling();
  const timer = setInterval(async () => {
    if (els.historyDialog.open && state.myOrders.length > 0) {
      await Promise.all(state.myOrders.slice(0, 8).map(refreshSingleOrderStatus));
      saveMyOrders();
      renderHistoryDialog();
    } else {
      stopStatusPolling();
    }
  }, 4000);
  state.unsubscribeStatus = () => clearInterval(timer);
}

function stopStatusPolling() {
  if (typeof state.unsubscribeStatus === 'function') {
    state.unsubscribeStatus();
    state.unsubscribeStatus = null;
  }
}

function renderReceipt(receipt) {
  const { totals } = receipt;
  const statusKey = receipt.status || 'pending';
  const statusText = CUSTOMER_STATUS_TEXT[statusKey] || '等待櫃檯接單中';

  const policy = state.store?.discountPolicy || { label: '來發會員優惠', shortTag: '已認定會員' };
  els.receiptContent.innerHTML = `
    <div class="receipt-shop">
      <h4 class="receipt-shop-name">${escapeHtml(state.store.name)}｜${escapeHtml(state.store.englishName)}</h4>
      <p class="receipt-order-no">${escapeHtml(receipt.orderNo)}</p>
      <small>${escapeHtml(receipt.timeStr)}</small>
      <div>
        <span class="live-status-pill live-status-pill--${escapeHtml(statusKey)}">${escapeHtml(statusText)}</span>
      </div>
    </div>

    <div class="receipt-meta-grid">
      <div>用餐方式：${escapeHtml(receipt.diningLabel)}</div>
      <div>優惠折抵：${receipt.isMember ? escapeHtml(policy.shortTag) : '待櫃檯核對'}</div>
      <div>品項件數：共 ${totals.totalQty} 件</div>
      <div>服務費：免收</div>
    </div>

    <ul class="receipt-items">
      ${receipt.items
        .map(
          (it) => `
          <li class="receipt-item">
            <div>
              <strong>${escapeHtml(it.name)} × ${it.qty}</strong>
              ${it.spec ? `<span class="receipt-item-spec">${escapeHtml(it.spec)}</span>` : ''}
              ${it.note ? `<span class="receipt-item-spec">備註：${escapeHtml(it.note)}</span>` : ''}
            </div>
            <span class="price-num">${formatPrice(it.lineTotal)}</span>
          </li>
        `
        )
        .join('')}
    </ul>

    <div class="receipt-totals">
      <div class="summary-row">
        <span>原價小計</span>
        <span class="price-num">${formatPrice(totals.subtotal)}</span>
      </div>
      ${
        totals.takeoutDiscount > 0
          ? `<div class="summary-row summary-discount"><span>外帶飲品折抵</span><span class="price-num">-${formatPrice(totals.takeoutDiscount)}</span></div>`
          : ''
      }
      ${
        totals.memberDiscount > 0
          ? `<div class="summary-row summary-discount"><span>${escapeHtml(policy.label)}</span><span class="price-num">-${formatPrice(totals.memberDiscount)}</span></div>`
          : ''
      }
      <div class="summary-divider"></div>
      <div class="summary-row summary-total">
        <span>應付總計</span>
        <span class="price-num">${formatPrice(totals.total)}</span>
      </div>
    </div>

    ${receipt.note ? `<div class="receipt-note-box">整筆備註：${escapeHtml(receipt.note)}</div>` : ''}
  `;
}

function formatReceiptPlainText(receipt) {
  const lines = [
    `【${state.store.name} ${state.store.englishName} 點餐單】`,
    `單號：${receipt.orderNo}`,
    `時間：${receipt.timeStr}`,
    `方式：${receipt.diningLabel}`,
    '------------------------------'
  ];
  for (const it of receipt.items) {
    lines.push(`${it.name} x${it.qty}  ${formatPrice(it.lineTotal)}`);
    if (it.spec) lines.push(`  (${it.spec})`);
    if (it.note) lines.push(`  備註：${it.note}`);
  }
  lines.push('------------------------------');
  lines.push(`小計：${formatPrice(receipt.totals.subtotal)}`);
  if (receipt.totals.takeoutDiscount > 0) {
    lines.push(`外帶飲品折抵：-${formatPrice(receipt.totals.takeoutDiscount)}`);
  }
  if (receipt.totals.memberDiscount > 0) {
    const label = state.store?.discountPolicy?.label || '來發會員優惠';
    lines.push(`${label}：-${formatPrice(receipt.totals.memberDiscount)}`);
  }
  lines.push(`應付總計：${formatPrice(receipt.totals.total)}`);
  if (receipt.note) lines.push(`整筆備註：${receipt.note}`);
  return lines.join('\n');
}

/* ==========================================================================
   我的訂單進度 Dialog（僅顯示本裝置已送出的訂單）
   ========================================================================== */

function renderHistoryDialog() {
  els.historyList.innerHTML = '';
  if (state.myOrders.length === 0) {
    els.historyList.innerHTML = '<div class="cart-empty"><p>尚未送出任何訂單</p></div>';
    els.clearHistoryBtn.disabled = true;
    return;
  }

  els.clearHistoryBtn.disabled = false;
  for (const rec of state.myOrders) {
    const statusKey = rec.status || 'pending';
    const statusText = CUSTOMER_STATUS_TEXT[statusKey] || '等待櫃檯接單中';
    const entry = document.createElement('article');
    entry.className = 'history-entry';
    entry.innerHTML = `
      <div class="history-entry-top">
        <span class="history-entry-no">${escapeHtml(rec.orderNo)}・${escapeHtml(rec.diningLabel)}</span>
        <span class="history-entry-time">${escapeHtml(rec.timeStr)}</span>
      </div>
      <div style="margin-bottom:8px;">
        <span class="live-status-pill live-status-pill--${escapeHtml(statusKey)}" style="margin-top:0;font-size:0.84rem;padding:2px 8px;">${escapeHtml(statusText)}</span>
      </div>
      <ul class="history-entry-items">
        ${rec.items
          .map(
            (it) =>
              `<li>${escapeHtml(it.name)} × ${it.qty}${it.spec ? `（${escapeHtml(it.spec)}）` : ''}</li>`
          )
          .join('')}
      </ul>
      <div class="history-entry-bottom">
        <span>共 ${rec.totals.totalQty} 件${rec.isMember ? `・${escapeHtml(state.store?.discountPolicy?.shortTag || '已認定會員')}` : ''}</span>
        <span class="price-num">總計 ${formatPrice(rec.totals.total)}</span>
      </div>
    `;
    els.historyList.appendChild(entry);
  }
}

/* ==========================================================================
   事件綁定與工具函式
   ========================================================================== */

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function openMobileCart() {
  els.orderPanel.classList.add('is-mobile-open');
  els.mobileCartBackdrop?.classList.remove('is-hidden');
}

function closeMobileCart() {
  els.orderPanel.classList.remove('is-mobile-open');
  els.mobileCartBackdrop?.classList.add('is-hidden');
}

function bindDialogBackdropClose(dialog) {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      dialog.close();
    }
  });
  dialog.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => dialog.close());
  });
}

function initEvents() {
  // 內用 / 外帶切換
  els.switchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.diningMode = btn.dataset.mode;
      els.switchBtns.forEach((b) => {
        const active = b.dataset.mode === state.diningMode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-checked', String(active));
      });
      renderMenu();
      renderCart();
      const takeoutOff = getStoreTakeoutDiscount();
      showToast(
        state.diningMode === 'takeout'
          ? takeoutOff > 0
            ? `已切換外帶模式，飲品每杯折 ${takeoutOff} 元`
            : '已切換外帶模式'
          : '已切換內用模式'
      );
    });
  });

  // 桌號、取餐人
  els.tableSelect.addEventListener('change', (e) => {
    state.tableNo = e.target.value;
    renderHeaderMeta();
  });

  els.customerName.addEventListener('input', (e) => {
    state.customerName = e.target.value;
    renderHeaderMeta();
  });

  // 搜尋
  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    els.searchClear.classList.toggle('is-hidden', !state.searchQuery);
    renderMenu();
  });

  els.searchClear.addEventListener('click', () => {
    state.searchQuery = '';
    els.searchInput.value = '';
    els.searchClear.classList.add('is-hidden');
    renderMenu();
    els.searchInput.focus();
  });

  // 客製化視窗數量與送出
  els.modalQtyMinus.addEventListener('click', () => {
    if (state.modalQty > 1) {
      state.modalQty -= 1;
      els.modalQtyValue.textContent = String(state.modalQty);
      updateModalPriceButton();
    }
  });

  els.modalQtyPlus.addEventListener('click', () => {
    if (state.modalQty < 20) {
      state.modalQty += 1;
      els.modalQtyValue.textContent = String(state.modalQty);
      updateModalPriceButton();
    }
  });

  els.customizeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state.modalItem) return;
    const options = readModalOptions();
    addOrUpdateCartItem(
      state.modalItem,
      options,
      els.itemNoteInput.value,
      state.modalQty,
      state.editingCartKey
    );
    const label = state.editingCartKey ? '已更新' : '已加入';
    showToast(`${label}「${state.modalItem.name}」`);
    els.customizeDialog.close();
  });

  // 清空與送出點餐
  els.clearCartBtn.addEventListener('click', () => {
    state.cart = [];
    saveCart();
    renderCart();
    showToast('已清空點餐單');
  });

  els.submitOrderBtn.addEventListener('click', submitOrder);

  // 單據操作
  els.copyReceiptBtn.addEventListener('click', async () => {
    if (!state.lastReceipt) return;
    const text = formatReceiptPlainText(state.lastReceipt);
    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製點餐單文字');
    } catch {
      showToast('此瀏覽器不支援自動複製，請手動複製');
    }
  });

  els.printReceiptBtn.addEventListener('click', () => window.print());
  els.newOrderBtn.addEventListener('click', () => els.receiptDialog.close());

  // 我的訂單進度
  els.historyBtn.addEventListener('click', async () => {
    renderHistoryDialog();
    els.historyDialog.showModal();
    await Promise.all(state.myOrders.slice(0, 8).map(refreshSingleOrderStatus));
    saveMyOrders();
    renderHistoryDialog();
    startHistoryStatusPolling();
  });

  els.clearHistoryBtn.addEventListener('click', () => {
    state.myOrders = [];
    saveMyOrders();
    renderHistoryDialog();
    renderCart();
    els.historyDialog.close();
    showToast('已清除本機訂單紀錄');
  });

  els.receiptDialog.addEventListener('close', stopStatusPolling);
  els.historyDialog.addEventListener('close', stopStatusPolling);

  // 行動版點餐單抽屜切換
  els.mobileCartTrigger.addEventListener('click', () => {
    if (els.orderPanel.classList.contains('is-mobile-open')) {
      closeMobileCart();
    } else {
      openMobileCart();
    }
  });

  els.mobileCartClose.addEventListener('click', closeMobileCart);
  els.mobileCartBackdrop?.addEventListener('click', closeMobileCart);

  bindDialogBackdropClose(els.customizeDialog);
  bindDialogBackdropClose(els.receiptDialog);
  bindDialogBackdropClose(els.historyDialog);
}

function renderStorePicker() {
  els.storePickerScreen.classList.remove('is-hidden');
  els.appShell.classList.add('is-hidden');
  document.title = '來發咖啡｜請選擇點餐門市';

  els.storePickerGrid.innerHTML = '';
  for (const s of STORES) {
    const a = document.createElement('a');
    a.className = 'store-choice-link';
    a.href = `?store=${encodeURIComponent(s.id)}`;
    a.innerHTML = `
      <div>
        <div class="store-choice-name">${escapeHtml(s.name)}</div>
        <div class="store-choice-meta">${escapeHtml(s.englishName)}・${escapeHtml(s.area)}</div>
      </div>
      <span class="store-choice-arrow">進入點餐 →</span>
    `;
    els.storePickerGrid.appendChild(a);
  }
}

function setupStoreBranding() {
  const s = state.store;
  document.title = `${s.name}｜點餐系統 ${s.englishName}`;
  els.brandTitle.textContent = s.name;
  els.brandSubtitle.textContent = `${s.englishName}・${s.area}`;

  els.tableSelect.innerHTML = '';
  for (const t of s.tables) {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = t;
    els.tableSelect.appendChild(opt);
  }
  state.tableNo = s.tables[0] || 'A1';
  els.tableSelect.value = state.tableNo;
}

function init() {
  if (!state.store) {
    renderStorePicker();
    return;
  }

  els.storePickerScreen.classList.add('is-hidden');
  els.appShell.classList.remove('is-hidden');
  setupStoreBranding();
  initEvents();
  renderCategoryTabs();
  renderMenu();
  renderCart();

  // 即時訂閱本分店獨立全菜單與今日甜點小白板
  subscribeStoreMenu(STORE_ID, (menu) => {
    state.storeMenu = menu || getDefaultStoreMenu(STORE_ID);
    state.menuLoaded = true;
    renderCategoryTabs();
    renderMenu();
    renderCart();
  });
}

init();
