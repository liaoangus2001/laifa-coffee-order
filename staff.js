/**
 * 來發咖啡｜員工接單系統前端
 * 支援：即時收單響鈴、認定會員折抵、全菜單與今日甜點白板編輯、修改訂單、刪除訂單
 */

import {
  CATEGORIES,
  COFFEE_CATEGORIES,
  ROAST_LEVELS,
  POUR_OVER_BEAN_PRESETS,
  getDessertPresetsForStore,
  getDefaultRoastAvailability
} from './menu-data.js';
import { STORES, getStoreById, getStoreFromUrl } from './stores.js';
import {
  getBackendMode,
  getDefaultStoreMenu,
  recalculateOrderTotals,
  checkStaffSession,
  loginStaff,
  logoutStaff,
  fetchTodayOrdersForStaff,
  subscribeStaffOrders,
  updateStaffOrder,
  updateStaffOrderStatus,
  updateStaffOrderMember,
  deleteStaffOrder,
  subscribeStoreMenu,
  saveStoreMenu
} from './order-service.js';

const LAST_STORE_KEY = 'laifa_staff_last_store_v1';

function resolveInitialStore() {
  const fromUrl = getStoreFromUrl();
  if (fromUrl) return fromUrl;
  const saved = getStoreById(localStorage.getItem(LAST_STORE_KEY));
  return saved || STORES[0];
}

const STATUS_META = {
  pending: { label: '新訂單・待接單', badgeClass: 'status-badge--pending' },
  preparing: { label: '製作中', badgeClass: 'status-badge--preparing' },
  ready: { label: '可取餐', badgeClass: 'status-badge--ready' },
  completed: { label: '已完成', badgeClass: 'status-badge--completed' },
  cancelled: { label: '已取消', badgeClass: 'status-badge--cancelled' }
};

const state = {
  mode: getBackendMode(),
  store: resolveInitialStore(),
  orders: [],
  filter: 'active',
  soundEnabled: true,
  unsubscribeOrders: null,
  unsubscribeMenu: null,
  storeMenu: getDefaultStoreMenu(resolveInitialStore().id),
  // 菜單管理暫存狀態
  draftMenuItems: [],
  draftRoastAvailability: getDefaultRoastAvailability(resolveInitialStore().id),
  draftPourOverBeans: [],
  menuMgrCategory: 'all',
  editingMenuIndex: null,
  // 修改／刪除訂單暫存狀態
  editingOrder: null,
  draftOrderItems: [],
  deletingOrder: null,
  audioCtx: null,
  flashedIds: new Set()
};

const els = {
  loginScreen: document.getElementById('loginScreen'),
  loginForm: document.getElementById('loginForm'),
  loginStoreSelect: document.getElementById('loginStoreSelect'),
  cloudLoginFields: document.getElementById('cloudLoginFields'),
  localLoginFields: document.getElementById('localLoginFields'),
  emailInput: document.getElementById('emailInput'),
  passwordInput: document.getElementById('passwordInput'),
  pinInput: document.getElementById('pinInput'),
  loginError: document.getElementById('loginError'),
  loginSubmitBtn: document.getElementById('loginSubmitBtn'),
  loginHint: document.getElementById('loginHint'),
  staffApp: document.getElementById('staffApp'),
  staffBrandTitle: document.getElementById('staffBrandTitle'),
  staffBrandSubtitle: document.getElementById('staffBrandSubtitle'),
  staffStoreSelect: document.getElementById('staffStoreSelect'),
  connIndicator: document.getElementById('connIndicator'),
  connText: document.getElementById('connText'),
  openMenuManagerBtn: document.getElementById('openMenuManagerBtn'),
  menuActiveCount: document.getElementById('menuActiveCount'),
  menuManagerTitle: document.getElementById('menuManagerTitle'),
  soundToggleBtn: document.getElementById('soundToggleBtn'),
  refreshBtn: document.getElementById('refreshBtn'),
  logoutBtn: document.getElementById('logoutBtn'),
  statPending: document.getElementById('statPending'),
  statPreparing: document.getElementById('statPreparing'),
  statReady: document.getElementById('statReady'),
  statTotalOrders: document.getElementById('statTotalOrders'),
  statRevenue: document.getElementById('statRevenue'),
  statusTabs: document.getElementById('statusTabs'),
  tabCountActive: document.getElementById('tabCountActive'),
  tabCountPending: document.getElementById('tabCountPending'),
  tabCountPreparing: document.getElementById('tabCountPreparing'),
  tabCountReady: document.getElementById('tabCountReady'),
  tabCountCompleted: document.getElementById('tabCountCompleted'),
  tabCountCancelled: document.getElementById('tabCountCancelled'),
  staffClock: document.getElementById('staffClock'),
  ordersGrid: document.getElementById('ordersGrid'),
  printTicketRoot: document.getElementById('printTicketRoot'),
  toast: document.getElementById('toast'),

  // 全菜單與甜點白板管理 Dialog
  menuManagerDialog: document.getElementById('menuManagerDialog'),
  menuMgrTabs: document.getElementById('menuMgrTabs'),
  roastControlPanel: document.getElementById('roastControlPanel'),
  roastToggleRow: document.getElementById('roastToggleRow'),
  pourOverPanel: document.getElementById('pourOverPanel'),
  pourOverCount: document.getElementById('pourOverCount'),
  clearPourOverBeansBtn: document.getElementById('clearPourOverBeansBtn'),
  pourOverNoteInput: document.getElementById('pourOverNoteInput'),
  pourOverPresetChips: document.getElementById('pourOverPresetChips'),
  newBeanName: document.getElementById('newBeanName'),
  newBeanRoast: document.getElementById('newBeanRoast'),
  newBeanPrice: document.getElementById('newBeanPrice'),
  newBeanNote: document.getElementById('newBeanNote'),
  addPourOverBeanBtn: document.getElementById('addPourOverBeanBtn'),
  pourOverBeansList: document.getElementById('pourOverBeansList'),
  dessertQuickPanel: document.getElementById('dessertQuickPanel'),
  dessertNoteInput: document.getElementById('dessertNoteInput'),
  menuUpdatedHint: document.getElementById('menuUpdatedHint'),
  presetChips: document.getElementById('presetChips'),
  loadAllDessertPresetsBtn: document.getElementById('loadAllDessertPresetsBtn'),
  menuItemForm: document.getElementById('menuItemForm'),
  menuItemFormHeading: document.getElementById('menuItemFormHeading'),
  cancelItemEditBtn: document.getElementById('cancelItemEditBtn'),
  editItemCategory: document.getElementById('editItemCategory'),
  editItemName: document.getElementById('editItemName'),
  editItemPrice: document.getElementById('editItemPrice'),
  editItemTag: document.getElementById('editItemTag'),
  editItemDesc: document.getElementById('editItemDesc'),
  drinkSpecControls: document.getElementById('drinkSpecControls'),
  dessertSpecControls: document.getElementById('dessertSpecControls'),
  editItemTemps: document.getElementById('editItemTemps'),
  editItemSugar: document.getElementById('editItemSugar'),
  editItemRoastWrap: document.getElementById('editItemRoastWrap'),
  editItemRoastSelectable: document.getElementById('editItemRoastSelectable'),
  editItemAddonOat: document.getElementById('editItemAddonOat'),
  editItemAddonShot: document.getElementById('editItemAddonShot'),
  editItemCanHeat: document.getElementById('editItemCanHeat'),
  saveMenuItemFormBtn: document.getElementById('saveMenuItemFormBtn'),
  menuDraftCount: document.getElementById('menuDraftCount'),
  resetDefaultDrinksBtn: document.getElementById('resetDefaultDrinksBtn'),
  menuDraftList: document.getElementById('menuDraftList'),
  publishMenuBtn: document.getElementById('publishMenuBtn'),

  // 修改訂單 Dialog
  editOrderDialog: document.getElementById('editOrderDialog'),
  editOrderForm: document.getElementById('editOrderForm'),
  editOrderNoBadge: document.getElementById('editOrderNoBadge'),
  editOrderDiningMode: document.getElementById('editOrderDiningMode'),
  editOrderTableWrap: document.getElementById('editOrderTableWrap'),
  editOrderTableNo: document.getElementById('editOrderTableNo'),
  editOrderCustomerWrap: document.getElementById('editOrderCustomerWrap'),
  editOrderCustomerName: document.getElementById('editOrderCustomerName'),
  editOrderStatus: document.getElementById('editOrderStatus'),
  editOrderIsMember: document.getElementById('editOrderIsMember'),
  editOrderDiscountLabel: document.getElementById('editOrderDiscountLabel'),
  editOrderItemsList: document.getElementById('editOrderItemsList'),
  editOrderAddSelect: document.getElementById('editOrderAddSelect'),
  editOrderAddBtn: document.getElementById('editOrderAddBtn'),
  editOrderNote: document.getElementById('editOrderNote'),
  editOrderTotalsPreview: document.getElementById('editOrderTotalsPreview'),
  saveEditOrderBtn: document.getElementById('saveEditOrderBtn'),

  // 刪除訂單確認 Dialog
  deleteOrderDialog: document.getElementById('deleteOrderDialog'),
  deleteOrderSummary: document.getElementById('deleteOrderSummary'),
  confirmDeleteOrderBtn: document.getElementById('confirmDeleteOrderBtn')
};

let toastTimer = null;

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 2500);
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatPrice(num) {
  return `$${Math.max(0, Number(num) || 0)}`;
}

function getCategoryName(id) {
  return CATEGORIES.find((c) => c.id === id)?.name || id;
}

/* ==========================================================================
   柔和咖啡廳新單提示音（Web Audio API）
   ========================================================================== */

function unlockAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!state.audioCtx) state.audioCtx = new AudioCtx();
    if (state.audioCtx.state === 'suspended') state.audioCtx.resume();
  } catch {
    // 忽略音效限制
  }
}

function playNewOrderChime() {
  if (!state.soundEnabled) return;
  try {
    unlockAudio();
    const ctx = state.audioCtx;
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.45);
    });
  } catch {
    // 忽略
  }
}

/* ==========================================================================
   連線狀態與訂閱管理
   ========================================================================== */

function setConnectionState(online, text) {
  els.connIndicator.classList.toggle('is-online', online);
  els.connIndicator.classList.toggle('is-offline', !online);
  els.connText.textContent = text;
}

function stopSubscription() {
  if (typeof state.unsubscribeOrders === 'function') {
    state.unsubscribeOrders();
    state.unsubscribeOrders = null;
  }
  if (typeof state.unsubscribeMenu === 'function') {
    state.unsubscribeMenu();
    state.unsubscribeMenu = null;
  }
}

function showLoginScreen(errorMsg = '') {
  stopSubscription();
  els.staffApp.classList.add('is-hidden');
  els.loginScreen.classList.remove('is-hidden');
  if (errorMsg) {
    els.loginError.textContent = errorMsg;
    els.loginError.classList.remove('is-hidden');
  } else {
    els.loginError.classList.add('is-hidden');
  }
  if (state.mode === 'firebase') els.emailInput.focus();
  else if (state.mode === 'local') {
    els.pinInput.value = '';
    els.pinInput.focus();
  }
}

function syncStoreSelectorsAndBranding() {
  const s = state.store;
  localStorage.setItem(LAST_STORE_KEY, s.id);
  els.loginStoreSelect.value = s.id;
  els.staffStoreSelect.value = s.id;
  els.staffBrandTitle.textContent = `${s.name}｜員工接單`;
  els.staffBrandSubtitle.textContent = `${s.englishName}・${s.area}`;
  els.menuManagerTitle.textContent = `${s.name}｜全菜單與今日甜點白板管理`;

  const url = new URL(window.location.href);
  if (url.searchParams.get('store') !== s.id) {
    url.searchParams.set('store', s.id);
    window.history.replaceState({}, '', url.toString());
  }
}

function populateStoreSelects() {
  for (const selectEl of [els.loginStoreSelect, els.staffStoreSelect]) {
    selectEl.innerHTML = '';
    for (const s of STORES) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.name}（${s.englishName}）`;
      selectEl.appendChild(opt);
    }
  }
  syncStoreSelectorsAndBranding();
}

async function enterDashboard() {
  els.loginScreen.classList.add('is-hidden');
  els.staffApp.classList.remove('is-hidden');
  syncStoreSelectorsAndBranding();
  setConnectionState(false, '連線中...');

  stopSubscription();
  const storeId = state.store.id;
  state.orders = [];
  state.storeMenu = getDefaultStoreMenu(storeId);
  renderAll();

  state.unsubscribeOrders = await subscribeStaffOrders(storeId, {
    onOrdersSnapshot: (list) => {
      if (state.store.id !== storeId) return;
      state.orders = list;
      renderAll();
    },
    onNewOrder: (order) => {
      if (state.store.id !== storeId) return;
      state.flashedIds.add(order.orderNo);
      setTimeout(() => state.flashedIds.delete(order.orderNo), 1600);
      renderAll();
      playNewOrderChime();
      showToast(`【${state.store.name}】收到新訂單 ${order.orderNo}（${order.diningLabel}）`);
    },
    onConnectionChange: (online, text) => setConnectionState(online, text),
    onUnauthorized: () => showLoginScreen('登入憑證已逾時或權限不足，請重新登入')
  });

  state.unsubscribeMenu = await subscribeStoreMenu(storeId, (menu) => {
    if (state.store.id !== storeId) return;
    state.storeMenu = menu || getDefaultStoreMenu(storeId);
    const availableCount = (state.storeMenu.items || []).filter((i) => !i.soldOut).length;
    els.menuActiveCount.textContent = String(availableCount);
  });
}

async function handleStatusChange(order, newStatus) {
  try {
    const updated = await updateStaffOrderStatus(state.store.id, order, newStatus);
    const idx = state.orders.findIndex((o) => o.orderNo === order.orderNo);
    if (idx !== -1) {
      state.orders[idx] = updated;
      renderAll();
    }
    showToast(`${order.orderNo} 已更新為「${STATUS_META[newStatus]?.label || newStatus}」`);
  } catch (err) {
    if (err?.code === 401) {
      showLoginScreen('登入已過期，請重新登入');
      return;
    }
    showToast(err.message || '更新狀態失敗，請稍後再試');
  }
}

async function handleMemberToggle(order) {
  const nextMember = !order.isMember;
  const policy = state.store.discountPolicy || {
    label: '來發會員優惠',
    shortTag: '已認定會員',
    perUnit: 'item',
    amount: 10
  };
  try {
    const updated = await updateStaffOrderMember(state.store.id, order, nextMember);
    const idx = state.orders.findIndex((o) => o.orderNo === order.orderNo);
    if (idx !== -1) {
      state.orders[idx] = updated;
      renderAll();
    }
    const offAmount = Number(updated.totals?.memberDiscount || 0);
    showToast(
      nextMember
        ? `${order.orderNo} ${policy.shortTag}（折抵 $${offAmount}）`
        : `${order.orderNo} 已取消${policy.label}`
    );
  } catch (err) {
    if (err?.code === 401) {
      showLoginScreen('登入已過期，請重新登入');
      return;
    }
    showToast(err.message || '更新優惠折抵失敗');
  }
}

/* ==========================================================================
   渲染統計、篩選與出餐工單
   ========================================================================== */

function getCounts() {
  const counts = {
    pending: 0,
    preparing: 0,
    ready: 0,
    completed: 0,
    cancelled: 0,
    validOrders: 0,
    revenue: 0
  };
  for (const o of state.orders) {
    if (counts[o.status] !== undefined) counts[o.status] += 1;
    if (o.status !== 'cancelled') {
      counts.validOrders += 1;
      counts.revenue += Number(o.totals?.total || 0);
    }
  }
  return counts;
}

function getFilteredOrders() {
  const activeRank = { pending: 0, preparing: 1, ready: 2 };
  if (state.filter === 'active') {
    return state.orders
      .filter((o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready')
      .sort((a, b) => {
        if (activeRank[a.status] !== activeRank[b.status]) {
          return activeRank[a.status] - activeRank[b.status];
        }
        return (a.id || 0) - (b.id || 0);
      });
  }
  return state.orders.filter((o) => o.status === state.filter);
}

function formatShortTime(createdAt) {
  if (!createdAt) return '';
  const parts = createdAt.split(' ');
  return parts[1] ? parts[1].slice(0, 5) : createdAt;
}

function renderAll() {
  const counts = getCounts();
  const activeCount = counts.pending + counts.preparing + counts.ready;

  els.statPending.textContent = String(counts.pending);
  els.statPreparing.textContent = String(counts.preparing);
  els.statReady.textContent = String(counts.ready);
  els.statTotalOrders.textContent = String(counts.validOrders);
  els.statRevenue.textContent = formatPrice(counts.revenue);

  els.tabCountActive.textContent = String(activeCount);
  els.tabCountPending.textContent = String(counts.pending);
  els.tabCountPreparing.textContent = String(counts.preparing);
  els.tabCountReady.textContent = String(counts.ready);
  els.tabCountCompleted.textContent = String(counts.completed);
  els.tabCountCancelled.textContent = String(counts.cancelled);

  document.title =
    counts.pending > 0
      ? `(${counts.pending} 筆新單) ${state.store.name}｜員工接單`
      : `${state.store.name}｜員工接單系統`;

  const list = getFilteredOrders();
  els.ordersGrid.innerHTML = '';

  if (list.length === 0) {
    els.ordersGrid.innerHTML = `
      <div class="orders-empty">
        <p>目前此分類沒有訂單</p>
        <p>顧客於點餐頁送出訂單後，將即時顯示於此處</p>
      </div>
    `;
    return;
  }

  for (const order of list) {
    els.ordersGrid.appendChild(createTicketCard(order));
  }
}

function createTicketCard(order) {
  const meta = STATUS_META[order.status] || { label: order.status, badgeClass: '' };
  const card = document.createElement('article');
  card.className = `ticket-card is-${order.status}${state.flashedIds.has(order.orderNo) ? ' is-flash' : ''}`;

  let primaryBtnHtml = '';
  if (order.status === 'pending') {
    primaryBtnHtml = `<button type="button" class="primary-btn ticket-main-btn ticket-main-btn--accept" data-next="preparing">接單並開始製作</button>`;
  } else if (order.status === 'preparing') {
    primaryBtnHtml = `<button type="button" class="primary-btn ticket-main-btn ticket-main-btn--ready" data-next="ready">製作完成・通知取餐</button>`;
  } else if (order.status === 'ready') {
    primaryBtnHtml = `<button type="button" class="primary-btn ticket-main-btn" data-next="completed">已取餐結案</button>`;
  }

  const canCancel = order.status === 'pending' || order.status === 'preparing';
  const canToggleMember = order.status !== 'cancelled';
  const memberDiscountVal = Number(order.totals?.memberDiscount || 0);
  const policy = state.store.discountPolicy || {
    label: '來發會員優惠',
    shortTag: '已認定會員',
    staffBtnLabel: '認定會員',
    staffActiveLabel: '已認定會員 ✓'
  };

  card.innerHTML = `
    <div class="ticket-header">
      <div>
        <h2 class="ticket-no">${escapeHtml(order.orderNo)}</h2>
        <p class="ticket-dining">${escapeHtml(order.diningLabel)}${order.isMember ? `・${escapeHtml(policy.shortTag)}` : ''}</p>
      </div>
      <div class="ticket-header-right">
        <span class="status-badge ${meta.badgeClass}">${escapeHtml(meta.label)}</span>
        <span class="ticket-time">下單 ${escapeHtml(formatShortTime(order.createdAt))}</span>
      </div>
    </div>

    <div class="ticket-body">
      <ul class="ticket-items">
        ${order.items
          .map(
            (it) => `
            <li class="ticket-item">
              <div class="ticket-item-top">
                <span class="ticket-item-name">${escapeHtml(it.name)}</span>
                <span class="ticket-item-qty">× ${it.qty}</span>
              </div>
              ${it.spec ? `<div class="ticket-item-spec">${escapeHtml(it.spec)}</div>` : ''}
              ${it.note ? `<p class="ticket-item-note">備註：${escapeHtml(it.note)}</p>` : ''}
            </li>
          `
          )
          .join('')}
      </ul>
      ${order.note ? `<div class="ticket-order-note">整筆備註：${escapeHtml(order.note)}</div>` : ''}
    </div>

    <div class="ticket-summary">
      <span>
        共 ${order.totals.totalQty} 件${order.totals.takeoutDiscount > 0 ? '・含外帶折抵' : ''}
        ${memberDiscountVal > 0 ? `<span class="ticket-discount-line">${escapeHtml(policy.shortTag)} -${formatPrice(memberDiscountVal)}</span>` : ''}
      </span>
      <span class="ticket-total price-num">應收 ${formatPrice(order.totals.total)}</span>
    </div>

    <div class="ticket-actions">
      ${primaryBtnHtml}
      ${
        canToggleMember
          ? `<button type="button" class="ticket-member-btn${order.isMember ? ' is-member-active' : ''}" data-member>${
              order.isMember ? escapeHtml(policy.staffActiveLabel) : escapeHtml(policy.staffBtnLabel)
            }</button>`
          : ''
      }
      <button type="button" class="secondary-btn ticket-sub-btn" data-edit-order>修改訂單</button>
      <button type="button" class="secondary-btn ticket-sub-btn" data-print>列印</button>
      ${canCancel ? `<button type="button" class="ticket-cancel-btn" data-cancel>取消</button>` : ''}
      <button type="button" class="ticket-delete-btn" data-delete-order>刪除</button>
    </div>
  `;

  card.querySelector('[data-next]')?.addEventListener('click', (e) => {
    handleStatusChange(order, e.currentTarget.dataset.next);
  });
  card.querySelector('[data-member]')?.addEventListener('click', () => handleMemberToggle(order));
  card.querySelector('[data-edit-order]')?.addEventListener('click', () => openEditOrderDialog(order));
  card.querySelector('[data-cancel]')?.addEventListener('click', () => handleStatusChange(order, 'cancelled'));
  card.querySelector('[data-delete-order]')?.addEventListener('click', () => openDeleteOrderDialog(order));
  card.querySelector('[data-print]')?.addEventListener('click', () => printSingleTicket(order));

  return card;
}

/* ==========================================================================
   全菜單與今日甜點白板管理視窗
   ========================================================================== */

function openMenuManagerDialog() {
  state.draftMenuItems = (state.storeMenu.items || []).map((it) => ({
    ...it,
    sizes: Array.isArray(it.sizes) ? it.sizes.map((s) => ({ ...s })) : undefined,
    choices: Array.isArray(it.choices) ? [...it.choices] : undefined,
    temps: Array.isArray(it.temps) ? [...it.temps] : undefined,
    allowAddons: Array.isArray(it.allowAddons) ? [...it.allowAddons] : undefined
  }));
  state.draftRoastAvailability = {
    ...getDefaultRoastAvailability(state.store.id),
    ...(state.storeMenu.roastAvailability || {})
  };
  state.draftPourOverBeans = (state.storeMenu.pourOverBeans || []).map((b) => ({ ...b }));
  state.menuMgrCategory = 'all';
  resetMenuItemForm();
  els.pourOverNoteInput.value = state.storeMenu.pourOverNote || '';
  els.dessertNoteInput.value = state.storeMenu.dessertNote || '';
  els.menuUpdatedHint.textContent = state.storeMenu.updatedAt
    ? `上次發布：${state.storeMenu.updatedAt}`
    : '目前為預設菜單';

  renderRoastControlPanel();
  renderMenuMgrTabs();
  renderMenuDraftUI();
  els.menuManagerDialog.showModal();
}

function renderPourOverPanel() {
  const showPourOver = state.menuMgrCategory === 'all' || state.menuMgrCategory === 'pour-over';
  els.pourOverPanel.classList.toggle('is-hidden', !showPourOver);
  if (!showPourOver) return;

  // 常用豆款快速按鈕
  els.pourOverPresetChips.innerHTML = '';
  for (const preset of POUR_OVER_BEAN_PRESETS) {
    const exists = state.draftPourOverBeans.some((b) => b.id === preset.id || b.name === preset.name);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-chip${exists ? ' is-added' : ''}`;
    btn.disabled = exists;
    btn.textContent = exists
      ? `${preset.name}（已加入）`
      : `＋ ${preset.name}（${preset.roast}）`;
    btn.addEventListener('click', () => {
      state.draftPourOverBeans.push({ ...preset, soldOut: false });
      renderPourOverPanel();
    });
    els.pourOverPresetChips.appendChild(btn);
  }

  els.pourOverCount.textContent = String(state.draftPourOverBeans.length);
  els.pourOverBeansList.innerHTML = '';

  if (state.draftPourOverBeans.length === 0) {
    els.pourOverBeansList.innerHTML =
      '<div class="whiteboard-empty"><p>尚未填寫今日手沖名單（顧客將顯示「請至櫃檯詢問或下單後至櫃檯確認」）</p></div>';
    return;
  }

  state.draftPourOverBeans.forEach((bean, idx) => {
    const row = document.createElement('div');
    row.className = `board-item-row${bean.soldOut ? ' is-sold-out' : ''}`;
    row.innerHTML = `
      <div class="board-item-info">
        <div class="board-item-name">${escapeHtml(bean.name)}${bean.roast ? `（${escapeHtml(bean.roast)}）` : ''}</div>
        <div class="board-item-desc">${escapeHtml(bean.note || '無額外風味說明')}${bean.price > 0 ? `・指定價 $${bean.price}` : '・沿用手沖預設價'}</div>
      </div>
      <div class="board-item-controls">
        <input type="number" class="board-price-edit" value="${Number(bean.price) || ''}" placeholder="預設價" min="0" max="9999" aria-label="指定售價（留白為預設價）" />
        <button type="button" class="soldout-toggle-btn${bean.soldOut ? ' is-sold-out' : ''}" data-bean-soldout>
          ${bean.soldOut ? '已售完' : '供應中'}
        </button>
        <button type="button" class="cart-mini-btn cart-mini-btn--danger" data-bean-del>移除</button>
      </div>
    `;

    row.querySelector('.board-price-edit').addEventListener('change', (e) => {
      state.draftPourOverBeans[idx].price = Math.max(0, Number(e.target.value) || 0);
    });
    row.querySelector('[data-bean-soldout]').addEventListener('click', () => {
      state.draftPourOverBeans[idx].soldOut = !state.draftPourOverBeans[idx].soldOut;
      renderPourOverPanel();
    });
    row.querySelector('[data-bean-del]').addEventListener('click', () => {
      state.draftPourOverBeans.splice(idx, 1);
      renderPourOverPanel();
    });

    els.pourOverBeansList.appendChild(row);
  });
}

function renderRoastControlPanel() {
  const showRoast = Boolean(state.store?.supportsRoastLevel);
  els.roastControlPanel.classList.toggle('is-hidden', !showRoast);
  if (!showRoast) return;

  els.roastToggleRow.innerHTML = '';
  for (const level of ROAST_LEVELS) {
    const isOn = state.draftRoastAvailability[level] !== false;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `roast-toggle-btn${isOn ? '' : ' is-off'}`;
    btn.textContent = isOn ? `${level}：供應中` : `${level}：已關閉`;
    btn.addEventListener('click', () => {
      state.draftRoastAvailability[level] = !isOn;
      renderRoastControlPanel();
    });
    els.roastToggleRow.appendChild(btn);
  }
}

function renderMenuMgrTabs() {
  els.menuMgrTabs.innerHTML = '';
  for (const cat of CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `category-tab${state.menuMgrCategory === cat.id ? ' is-active' : ''}`;
    btn.textContent = cat.id === 'dessert' ? '每日手作甜點（白板）' : cat.name;
    btn.addEventListener('click', () => {
      state.menuMgrCategory = cat.id;
      if (cat.id !== 'all' && state.editingMenuIndex === null) {
        els.editItemCategory.value = cat.id;
        syncMenuItemFormSpecVisibility();
      }
      renderMenuMgrTabs();
      renderMenuDraftUI();
    });
    els.menuMgrTabs.appendChild(btn);
  }
}

function syncMenuItemFormSpecVisibility() {
  const cat = els.editItemCategory.value;
  const isDessert = cat === 'dessert';
  const isFood = cat === 'food';
  const isDrink = !isDessert && !isFood;
  const isCoffee = COFFEE_CATEGORIES.has(cat);

  els.drinkSpecControls.classList.toggle('is-hidden', !isDrink);
  els.dessertSpecControls.classList.toggle('is-hidden', !isDessert);
  // 全門市規則：咖啡不可調整甜度，隱藏甜度下拉選單
  els.editItemSugar.classList.toggle('is-hidden', isCoffee);
  // 僅來發咖啡鶯支援咖啡焙度開關
  els.editItemRoastWrap.classList.toggle('is-hidden', !(state.store?.supportsRoastLevel && isCoffee));
}

function resetMenuItemForm() {
  state.editingMenuIndex = null;
  els.menuItemForm.reset();
  els.editItemCategory.value = state.menuMgrCategory === 'all' ? 'black' : state.menuMgrCategory;
  els.editItemTemps.value = 'both';
  els.editItemSugar.value = 'none';
  els.editItemRoastSelectable.checked = Boolean(state.store?.supportsRoastLevel);
  els.editItemAddonOat.checked = false;
  els.editItemAddonShot.checked = false;
  els.editItemCanHeat.checked = false;
  els.menuItemFormHeading.textContent = '新增菜單品項';
  els.saveMenuItemFormBtn.textContent = '＋加入菜單列表';
  els.cancelItemEditBtn.classList.add('is-hidden');
  syncMenuItemFormSpecVisibility();
}

function loadItemIntoForm(index) {
  const item = state.draftMenuItems[index];
  if (!item) return;
  state.editingMenuIndex = index;
  els.editItemCategory.value = item.category || 'black';
  els.editItemName.value = item.name || '';
  els.editItemPrice.value = String(item.price ?? 0);
  els.editItemTag.value = item.tag || '';
  els.editItemDesc.value = item.description || '';

  if (item.category === 'dessert') {
    els.editItemCanHeat.checked = Boolean(item.canHeat);
  } else if (item.category !== 'food') {
    const temps = item.temps || ['hot', 'iced'];
    els.editItemTemps.value = temps.length === 2 ? 'both' : temps[0] || 'both';
    els.editItemSugar.value = item.sugarMode || 'none';
    els.editItemRoastSelectable.checked = Boolean(item.roastSelectable);
    const addons = item.allowAddons || [];
    els.editItemAddonOat.checked = addons.includes('oat-milk');
    els.editItemAddonShot.checked = addons.includes('extra-shot');
  }

  els.menuItemFormHeading.textContent = `編輯品項：${item.name}`;
  els.saveMenuItemFormBtn.textContent = '套用此品項修改';
  els.cancelItemEditBtn.classList.remove('is-hidden');
  syncMenuItemFormSpecVisibility();
  els.editItemName.focus();
}

function renderMenuDraftUI() {
  renderPourOverPanel();

  // 甜點快捷區塊只在「全部」或「甜點」頁籤顯示
  const showDessertPanel = state.menuMgrCategory === 'all' || state.menuMgrCategory === 'dessert';
  els.dessertQuickPanel.classList.toggle('is-hidden', !showDessertPanel);

  // 渲染常用甜點快速按鈕（依目前門市帶入專屬甜點範本）
  if (showDessertPanel) {
    const presets = getDessertPresetsForStore(state.store.id);
    els.presetChips.innerHTML = '';
    for (const preset of presets) {
      const exists = state.draftMenuItems.some(
        (it) => it.category === 'dessert' && (it.id === preset.id || it.name === preset.name)
      );
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-chip${exists ? ' is-added' : ''}`;
      btn.disabled = exists;
      btn.textContent = exists ? `${preset.name}（已在白板）` : `＋ ${preset.name} $${preset.price}`;
      btn.addEventListener('click', () => {
        state.draftMenuItems.push({
          ...preset,
          category: 'dessert',
          isDrink: false,
          soldOut: false
        });
        renderMenuDraftUI();
      });
      els.presetChips.appendChild(btn);
    }
  }

  // 依頁籤篩選目前品項列表（保留原始索引供編輯／刪除）
  const indexed = state.draftMenuItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => state.menuMgrCategory === 'all' || item.category === state.menuMgrCategory);

  els.menuDraftCount.textContent = String(indexed.length);
  els.menuDraftList.innerHTML = '';

  if (indexed.length === 0) {
    els.menuDraftList.innerHTML =
      '<div class="whiteboard-empty"><p>此分類目前尚無品項</p><p>可由上方表單新增，或從常用甜點快速加入</p></div>';
    return;
  }

  for (const { item, idx } of indexed) {
    const row = document.createElement('div');
    row.className = `board-item-row${item.soldOut ? ' is-sold-out' : ''}`;
    row.innerHTML = `
      <div class="board-item-info">
        <div class="board-item-name">
          ${escapeHtml(item.name)}${item.tag ? ` [${escapeHtml(item.tag)}]` : ''}
        </div>
        <div class="board-item-desc">
          ${escapeHtml(getCategoryName(item.category))}${item.description ? `・${escapeHtml(item.description)}` : ''}
        </div>
      </div>
      <div class="board-item-controls">
        <input type="number" class="board-price-edit" value="${Number(item.price) || 0}" min="0" max="9999" aria-label="修改售價" />
        <button type="button" class="soldout-toggle-btn${item.soldOut ? ' is-sold-out' : ''}" data-soldout>
          ${item.soldOut ? '已售完' : '供應中'}
        </button>
        <button type="button" class="cart-mini-btn" data-edit>編輯</button>
        <button type="button" class="cart-mini-btn cart-mini-btn--danger" data-del>移除</button>
      </div>
    `;

    row.querySelector('.board-price-edit').addEventListener('change', (e) => {
      state.draftMenuItems[idx].price = Math.max(0, Number(e.target.value) || 0);
    });
    row.querySelector('[data-soldout]').addEventListener('click', () => {
      state.draftMenuItems[idx].soldOut = !state.draftMenuItems[idx].soldOut;
      renderMenuDraftUI();
    });
    row.querySelector('[data-edit]').addEventListener('click', () => loadItemIntoForm(idx));
    row.querySelector('[data-del]').addEventListener('click', () => {
      state.draftMenuItems.splice(idx, 1);
      if (state.editingMenuIndex === idx) resetMenuItemForm();
      else if (state.editingMenuIndex !== null && state.editingMenuIndex > idx) {
        state.editingMenuIndex -= 1;
      }
      renderMenuDraftUI();
    });

    els.menuDraftList.appendChild(row);
  }
}

async function publishStoreMenu() {
  els.publishMenuBtn.disabled = true;
  els.publishMenuBtn.textContent = '發布中...';
  try {
    const saved = await saveStoreMenu(state.store.id, {
      items: state.draftMenuItems,
      roastAvailability: state.draftRoastAvailability,
      pourOverBeans: state.draftPourOverBeans,
      pourOverNote: els.pourOverNoteInput.value.trim(),
      dessertNote: els.dessertNoteInput.value.trim()
    });
    state.storeMenu = saved;
    const availableCount = (saved.items || []).filter((i) => !i.soldOut).length;
    els.menuActiveCount.textContent = String(availableCount);
    els.menuManagerDialog.close();
    showToast(`已發布「${state.store.name}」最新菜單（供應中 ${availableCount} 項）`);
  } catch (err) {
    if (err?.code === 401) {
      els.menuManagerDialog.close();
      showLoginScreen('登入已過期，請重新登入');
      return;
    }
    showToast(err.message || '發布失敗，請確認 Firebase 安全規則已更新');
  } finally {
    els.publishMenuBtn.disabled = false;
    els.publishMenuBtn.textContent = '儲存並發布至點餐頁';
  }
}

/* ==========================================================================
   員工修改訂單與刪除訂單視窗
   ========================================================================== */

function openEditOrderDialog(order) {
  state.editingOrder = order;
  state.draftOrderItems = (order.items || []).map((it) => {
    const menuMatch = (state.storeMenu.items || []).find((m) => m.id === it.itemId || m.name === it.name);
    const inferredDrink =
      it.isDrink !== undefined ? Boolean(it.isDrink) : menuMatch ? Boolean(menuMatch.isDrink) : true;
    const qty = Math.max(1, Number(it.qty) || 1);
    const unitPrice =
      it.unitPrice !== undefined ? Number(it.unitPrice) : Math.round((Number(it.lineTotal) || 0) / qty);
    return {
      itemId: it.itemId || '',
      name: it.name || '',
      isDrink: inferredDrink,
      spec: it.spec || '',
      note: it.note || '',
      qty,
      unitPrice
    };
  });

  els.editOrderNoBadge.textContent = order.orderNo;
  els.editOrderDiningMode.value = order.diningMode === 'takeout' ? 'takeout' : 'dine-in';
  const takeoutOpt = els.editOrderDiningMode.querySelector('option[value="takeout"]');
  if (takeoutOpt) {
    const off = Number(state.store?.takeoutDrinkDiscount ?? 20);
    takeoutOpt.textContent = off > 0 ? `外帶（飲品每杯折 ${off}）` : '外帶';
  }
  els.editOrderDiscountLabel.textContent =
    state.store?.discountPolicy?.editCheckboxLabel || '認定為來發會員（全品項每件折 10 元）';
  els.editOrderTableNo.value = order.tableNo || 'A1';
  els.editOrderCustomerName.value = order.customerName || '';
  els.editOrderStatus.value = order.status || 'pending';
  els.editOrderIsMember.checked = Boolean(order.isMember);
  els.editOrderNote.value = order.note || '';

  syncEditOrderDiningFields();
  populateEditOrderAddSelect();
  renderEditOrderItems();
  els.editOrderDialog.showModal();
}

function syncEditOrderDiningFields() {
  const isTakeout = els.editOrderDiningMode.value === 'takeout';
  els.editOrderTableWrap.classList.toggle('is-hidden', isTakeout);
  els.editOrderCustomerWrap.classList.toggle('is-hidden', !isTakeout);
}

function populateEditOrderAddSelect() {
  els.editOrderAddSelect.innerHTML = '';
  const items = state.storeMenu.items || [];
  for (const it of items) {
    const opt = document.createElement('option');
    opt.value = it.id;
    opt.textContent = `${getCategoryName(it.category)}｜${it.name}（$${it.price}）`;
    els.editOrderAddSelect.appendChild(opt);
  }
}

function renderEditOrderItems() {
  els.editOrderItemsList.innerHTML = '';
  if (state.draftOrderItems.length === 0) {
    els.editOrderItemsList.innerHTML =
      '<div class="whiteboard-empty"><p>目前沒有品項（請從下方加點品項，或改用刪除訂單）</p></div>';
  } else {
    state.draftOrderItems.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'edit-order-item-row';
      row.innerHTML = `
        <div class="edit-order-item-head">
          <span class="edit-order-item-name">${escapeHtml(it.name)}</span>
          <div class="board-item-controls">
            <div class="qty-stepper">
              <button type="button" class="qty-btn" data-minus aria-label="減少數量">－</button>
              <span class="qty-value">${it.qty}</span>
              <button type="button" class="qty-btn" data-plus aria-label="增加數量">＋</button>
            </div>
            <input type="number" class="board-price-edit" data-price value="${it.unitPrice}" min="0" max="9999" aria-label="單價" />
            <button type="button" class="cart-mini-btn cart-mini-btn--danger" data-remove>移除</button>
          </div>
        </div>
        <div class="edit-order-item-inputs">
          <input type="text" class="text-control" data-spec value="${escapeHtml(it.spec)}" placeholder="規格（例：冰飲・少冰・微糖）" maxlength="80" />
          <input type="text" class="text-control" data-note value="${escapeHtml(it.note)}" placeholder="單品備註（選填）" maxlength="60" />
        </div>
      `;

      row.querySelector('[data-minus]').addEventListener('click', () => {
        if (state.draftOrderItems[idx].qty > 1) {
          state.draftOrderItems[idx].qty -= 1;
          renderEditOrderItems();
        }
      });
      row.querySelector('[data-plus]').addEventListener('click', () => {
        if (state.draftOrderItems[idx].qty < 50) {
          state.draftOrderItems[idx].qty += 1;
          renderEditOrderItems();
        }
      });
      row.querySelector('[data-price]').addEventListener('input', (e) => {
        state.draftOrderItems[idx].unitPrice = Math.max(0, Number(e.target.value) || 0);
        renderEditOrderTotalsPreview();
      });
      row.querySelector('[data-spec]').addEventListener('input', (e) => {
        state.draftOrderItems[idx].spec = e.target.value;
      });
      row.querySelector('[data-note]').addEventListener('input', (e) => {
        state.draftOrderItems[idx].note = e.target.value;
      });
      row.querySelector('[data-remove]').addEventListener('click', () => {
        state.draftOrderItems.splice(idx, 1);
        renderEditOrderItems();
      });

      els.editOrderItemsList.appendChild(row);
    });
  }
  renderEditOrderTotalsPreview();
}

function renderEditOrderTotalsPreview() {
  const diningMode = els.editOrderDiningMode.value;
  const isMember = els.editOrderIsMember.checked;
  const totals = recalculateOrderTotals(state.draftOrderItems, diningMode, isMember, state.store.id);
  const policyLabel = state.store?.discountPolicy?.label || '來發會員優惠';

  els.editOrderTotalsPreview.innerHTML = `
    <div class="summary-row"><span>原價小計（共 ${totals.totalQty} 件）</span><span class="price-num">${formatPrice(totals.subtotal)}</span></div>
    ${totals.takeoutDiscount > 0 ? `<div class="summary-row summary-discount"><span>外帶飲品折抵</span><span class="price-num">-${formatPrice(totals.takeoutDiscount)}</span></div>` : ''}
    ${totals.memberDiscount > 0 ? `<div class="summary-row summary-discount"><span>${escapeHtml(policyLabel)}</span><span class="price-num">-${formatPrice(totals.memberDiscount)}</span></div>` : ''}
    <div class="summary-divider"></div>
    <div class="summary-row summary-total"><span>修改後應收總計</span><span class="price-num">${formatPrice(totals.total)}</span></div>
  `;
}

function openDeleteOrderDialog(order) {
  state.deletingOrder = order;
  els.deleteOrderSummary.textContent = `即將刪除訂單 ${order.orderNo}（${order.diningLabel}，共 ${order.totals.totalQty} 件，應收 ${formatPrice(order.totals.total)}）。`;
  els.deleteOrderDialog.showModal();
}

function printSingleTicket(order) {
  els.printTicketRoot.innerHTML = `
    <div style="max-width:320px;margin:0 auto;font-family:var(--font-kai);color:#1a1816;">
      <div style="text-align:center;border-bottom:1px dashed #1a1816;padding-bottom:10px;margin-bottom:10px;">
        <div style="font-size:1.25rem;font-weight:700;letter-spacing:0.15em;">${escapeHtml(state.store.name)} 出餐工作單</div>
        <div style="font-size:1.7rem;font-weight:700;margin:4px 0;">${escapeHtml(order.orderNo)}</div>
        <div>${escapeHtml(order.diningLabel)}｜${escapeHtml(order.createdAt)}</div>
      </div>
      <div style="border-bottom:1px dashed #1a1816;padding-bottom:10px;margin-bottom:10px;">
        ${order.items
          .map(
            (it) => `
            <div style="margin:8px 0;">
              <div style="display:flex;justify-content:space-between;font-weight:700;font-size:1.05rem;">
                <span>${escapeHtml(it.name)} × ${it.qty}</span>
                <span>${formatPrice(it.lineTotal)}</span>
              </div>
              ${it.spec ? `<div style="font-size:0.9rem;">${escapeHtml(it.spec)}</div>` : ''}
              ${it.note ? `<div style="font-size:0.9rem;font-weight:700;">※ 備註：${escapeHtml(it.note)}</div>` : ''}
            </div>
          `
          )
          .join('')}
      </div>
      ${order.note ? `<div style="margin-bottom:10px;font-weight:700;">整筆備註：${escapeHtml(order.note)}</div>` : ''}
      <div style="display:flex;justify-content:space-between;font-size:1.15rem;font-weight:700;">
        <span>應收總計（共 ${order.totals.totalQty} 件）</span>
        <span>${formatPrice(order.totals.total)}</span>
      </div>
    </div>
  `;
  window.print();
}

function updateClock() {
  const now = new Date();
  els.staffClock.textContent = now.toLocaleString('zh-TW', {
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}

function configureLoginFormUI() {
  if (state.mode === 'firebase') {
    els.cloudLoginFields.classList.remove('is-hidden');
    els.localLoginFields.classList.add('is-hidden');
    els.emailInput.required = true;
    els.passwordInput.required = true;
    els.pinInput.required = false;
    els.loginHint.textContent = '請使用門市於 Firebase 建立的員工帳號密碼登入（顧客無法註冊）';
  } else if (state.mode === 'local') {
    els.cloudLoginFields.classList.add('is-hidden');
    els.localLoginFields.classList.remove('is-hidden');
    els.emailInput.required = false;
    els.passwordInput.required = false;
    els.pinInput.required = true;
    els.loginHint.textContent = '目前為本機伺服器模式・預設密碼 8888';
  } else {
    els.cloudLoginFields.classList.add('is-hidden');
    els.localLoginFields.classList.add('is-hidden');
    els.loginSubmitBtn.disabled = true;
    els.loginError.textContent = '尚未填入 Firebase 設定：請更新 firebase-config.js';
    els.loginError.classList.remove('is-hidden');
  }
}

function bindDialogClose(dialog) {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => dialog.close());
  });
}

/* ==========================================================================
   事件綁定與初始化
   ========================================================================== */

function initEvents() {
  // 分店切換（登入頁與看板頁首）
  els.loginStoreSelect.addEventListener('change', (e) => {
    const next = getStoreById(e.target.value);
    if (next) {
      state.store = next;
      syncStoreSelectorsAndBranding();
    }
  });

  els.staffStoreSelect.addEventListener('change', async (e) => {
    const next = getStoreById(e.target.value);
    if (next && next.id !== state.store.id) {
      state.store = next;
      syncStoreSelectorsAndBranding();
      await enterDashboard();
      showToast(`已切換至「${next.name}」接單與菜單管理`);
    }
  });

  // 登入
  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    unlockAudio();
    els.loginError.classList.add('is-hidden');
    els.loginSubmitBtn.disabled = true;
    els.loginSubmitBtn.textContent = '驗證登入中...';
    try {
      await loginStaff({
        email: els.emailInput.value,
        password: els.passwordInput.value,
        pin: els.pinInput.value
      });
      await enterDashboard();
    } catch (err) {
      els.loginError.textContent = err.message;
      els.loginError.classList.remove('is-hidden');
    } finally {
      els.loginSubmitBtn.disabled = false;
      els.loginSubmitBtn.textContent = '進入接單系統';
    }
  });

  // 狀態頁籤
  els.statusTabs.querySelectorAll('.category-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      els.statusTabs.querySelectorAll('.category-tab').forEach((b) => {
        const active = b.dataset.filter === state.filter;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderAll();
    });
  });

  // 提示音、同步、登出
  els.soundToggleBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    els.soundToggleBtn.textContent = `提示音：${state.soundEnabled ? '開啟' : '靜音'}`;
    els.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    if (state.soundEnabled) {
      playNewOrderChime();
      showToast('已開啟新訂單提示音');
    } else {
      showToast('已切換為靜音');
    }
  });

  els.refreshBtn.addEventListener('click', async () => {
    try {
      state.orders = await fetchTodayOrdersForStaff(state.store.id);
      renderAll();
      showToast(`已同步「${state.store.name}」最新訂單`);
    } catch {
      showToast('同步失敗，請檢查網路連線');
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    await logoutStaff();
    showLoginScreen();
  });

  // ===== 全菜單、手沖名單與甜點白板管理 =====
  els.openMenuManagerBtn.addEventListener('click', openMenuManagerDialog);
  els.editItemCategory.addEventListener('change', syncMenuItemFormSpecVisibility);
  els.cancelItemEditBtn.addEventListener('click', resetMenuItemForm);

  els.clearPourOverBeansBtn.addEventListener('click', () => {
    state.draftPourOverBeans = [];
    renderPourOverPanel();
  });

  els.addPourOverBeanBtn.addEventListener('click', () => {
    const name = els.newBeanName.value.trim();
    if (!name) {
      showToast('請輸入手沖豆名稱');
      els.newBeanName.focus();
      return;
    }
    state.draftPourOverBeans.push({
      id: `bean-${Date.now()}`,
      name,
      roast: els.newBeanRoast.value || '淺焙',
      price: Math.max(0, Number(els.newBeanPrice.value) || 0),
      note: els.newBeanNote.value.trim(),
      soldOut: false
    });
    els.newBeanName.value = '';
    els.newBeanPrice.value = '';
    els.newBeanNote.value = '';
    renderPourOverPanel();
    showToast(`已加入今日手沖名單「${name}」（按下方發布生效）`);
  });

  els.loadAllDessertPresetsBtn.addEventListener('click', () => {
    const presets = getDessertPresetsForStore(state.store.id);
    for (const preset of presets) {
      if (
        !state.draftMenuItems.some(
          (it) => it.category === 'dessert' && (it.id === preset.id || it.name === preset.name)
        )
      ) {
        state.draftMenuItems.push({ ...preset, category: 'dessert', isDrink: false, soldOut: false });
      }
    }
    renderMenuDraftUI();
  });

  els.resetDefaultDrinksBtn.addEventListener('click', () => {
    const existingDesserts = state.draftMenuItems.filter((it) => it.category === 'dessert');
    state.draftMenuItems = [...getDefaultStoreMenu(state.store.id).items, ...existingDesserts];
    state.draftRoastAvailability = getDefaultRoastAvailability(state.store.id);
    resetMenuItemForm();
    renderRoastControlPanel();
    renderMenuDraftUI();
    showToast(`已還原「${state.store.name}」預設菜單（記得按「儲存並發布」生效）`);
  });

  els.menuItemForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const category = els.editItemCategory.value;
    const isDrink = category !== 'dessert' && category !== 'food';
    const isCoffee = COFFEE_CATEGORIES.has(category);
    const name = els.editItemName.value.trim();
    const price = Math.max(0, Number(els.editItemPrice.value) || 0);
    if (!name) return;

    const existing =
      state.editingMenuIndex !== null ? state.draftMenuItems[state.editingMenuIndex] : null;

    const itemObj = {
      id: existing?.id || `item-${Date.now()}`,
      category,
      name,
      price,
      isDrink,
      isCoffee,
      tag: els.editItemTag.value.trim(),
      description: els.editItemDesc.value.trim(),
      soldOut: Boolean(existing?.soldOut)
    };
    if (existing?.sizes) {
      const diff = price - Number(existing.price || 0);
      itemObj.sizes = existing.sizes.map((s) => ({
        label: s.label,
        price: Math.max(0, Number(s.price || 0) + diff)
      }));
    }
    if (existing?.choices) {
      itemObj.choices = [...existing.choices];
      itemObj.choicesLabel = existing.choicesLabel || '口味選擇';
    }

    if (isDrink) {
      const tVal = els.editItemTemps.value;
      const temps = tVal === 'both' ? ['hot', 'iced'] : [tVal];
      const addons = [];
      if (els.editItemAddonOat.checked) addons.push('oat-milk');
      if (els.editItemAddonShot.checked) addons.push('extra-shot');
      Object.assign(itemObj, {
        temps,
        defaultTemp: temps.includes(existing?.defaultTemp) ? existing.defaultTemp : temps[0],
        iceAdjustable: existing?.iceAdjustable !== false,
        fixedIceLabel: existing?.fixedIceLabel || '',
        sugarMode: isCoffee ? 'none' : els.editItemSugar.value || 'none',
        defaultSugar: existing?.defaultSugar || '無糖',
        fixedSugarLabel: existing?.fixedSugarLabel || '甜度固定',
        allowAddons: addons,
        roastSelectable: isCoffee ? Boolean(els.editItemRoastSelectable.checked) : false
      });
    } else if (category === 'dessert') {
      itemObj.canHeat = els.editItemCanHeat.checked;
      itemObj.defaultHeat = itemObj.canHeat ? '微烤加熱' : '';
    }

    if (state.editingMenuIndex !== null) {
      state.draftMenuItems[state.editingMenuIndex] = itemObj;
      showToast(`已更新「${name}」（按下方發布生效）`);
    } else {
      state.draftMenuItems.push(itemObj);
      showToast(`已加入「${name}」（按下方發布生效）`);
    }

    resetMenuItemForm();
    renderMenuDraftUI();
  });

  els.publishMenuBtn.addEventListener('click', publishStoreMenu);

  // ===== 修改訂單 =====
  els.editOrderDiningMode.addEventListener('change', () => {
    syncEditOrderDiningFields();
    renderEditOrderTotalsPreview();
  });
  els.editOrderIsMember.addEventListener('change', renderEditOrderTotalsPreview);

  els.editOrderAddBtn.addEventListener('click', () => {
    const selectedId = els.editOrderAddSelect.value;
    const item = (state.storeMenu.items || []).find((m) => m.id === selectedId);
    if (!item) return;
    state.draftOrderItems.push({
      itemId: item.id,
      name: item.name,
      isDrink: Boolean(item.isDrink),
      spec: item.isDrink ? (item.temps?.[0] === 'hot' ? '熱飲' : '冰飲・少冰') : (item.canHeat ? '微烤加熱' : ''),
      note: '',
      qty: 1,
      unitPrice: Number(item.price) || 0
    });
    renderEditOrderItems();
  });

  els.editOrderForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.editingOrder) return;
    if (state.draftOrderItems.length === 0) {
      showToast('訂單至少須保留一項餐點，若要整筆移除請使用刪除訂單');
      return;
    }

    els.saveEditOrderBtn.disabled = true;
    els.saveEditOrderBtn.textContent = '儲存中...';
    try {
      const updated = await updateStaffOrder(state.store.id, state.editingOrder, {
        diningMode: els.editOrderDiningMode.value,
        tableNo: els.editOrderTableNo.value.trim() || 'A1',
        customerName: els.editOrderCustomerName.value.trim(),
        status: els.editOrderStatus.value,
        isMember: els.editOrderIsMember.checked,
        note: els.editOrderNote.value.trim(),
        items: state.draftOrderItems
      });
      const idx = state.orders.findIndex((o) => o.orderNo === updated.orderNo);
      if (idx !== -1) state.orders[idx] = updated;
      renderAll();
      els.editOrderDialog.close();
      showToast(`已更新訂單 ${updated.orderNo}`);
    } catch (err) {
      if (err?.code === 401) {
        els.editOrderDialog.close();
        showLoginScreen('登入已過期，請重新登入');
        return;
      }
      showToast(err.message || '儲存修改失敗，請確認 Firebase 安全規則已更新');
    } finally {
      els.saveEditOrderBtn.disabled = false;
      els.saveEditOrderBtn.textContent = '儲存訂單修改';
    }
  });

  // ===== 刪除訂單 =====
  els.confirmDeleteOrderBtn.addEventListener('click', async () => {
    if (!state.deletingOrder) return;
    const target = state.deletingOrder;
    els.confirmDeleteOrderBtn.disabled = true;
    els.confirmDeleteOrderBtn.textContent = '刪除中...';
    try {
      await deleteStaffOrder(state.store.id, target);
      state.orders = state.orders.filter((o) => o.orderNo !== target.orderNo);
      renderAll();
      els.deleteOrderDialog.close();
      showToast(`已永久刪除訂單 ${target.orderNo}`);
    } catch (err) {
      if (err?.code === 401) {
        els.deleteOrderDialog.close();
        showLoginScreen('登入已過期，請重新登入');
        return;
      }
      showToast(err.message || '刪除失敗，請確認 Firebase 安全規則已允許員工刪除');
    } finally {
      els.confirmDeleteOrderBtn.disabled = false;
      els.confirmDeleteOrderBtn.textContent = '確認永久刪除';
    }
  });

  bindDialogClose(els.menuManagerDialog);
  bindDialogClose(els.editOrderDialog);
  bindDialogClose(els.deleteOrderDialog);
}

async function init() {
  populateStoreSelects();
  configureLoginFormUI();
  initEvents();
  updateClock();
  setInterval(updateClock, 1000);

  if (state.mode !== 'unconfigured') {
    const authed = await checkStaffSession(state.store.id);
    if (authed) {
      await enterDashboard();
      return;
    }
  }
  showLoginScreen();
}

init();
