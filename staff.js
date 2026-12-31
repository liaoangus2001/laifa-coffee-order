/**
 * 來發咖啡｜員工接單系統前端（自動支援 Firebase Firestore 雲端模式與本機伺服器模式）
 */

import { DESSERT_PRESETS, MEMBER_ITEM_DISCOUNT } from './menu-data.js';
import {
  getBackendMode,
  checkStaffSession,
  loginStaff,
  logoutStaff,
  fetchTodayOrdersForStaff,
  subscribeStaffOrders,
  updateStaffOrderStatus,
  updateStaffOrderMember,
  subscribeDessertBoard,
  saveDessertBoard
} from './order-service.js';

const STATUS_META = {
  pending: { label: '新訂單・待接單', badgeClass: 'status-badge--pending' },
  preparing: { label: '製作中', badgeClass: 'status-badge--preparing' },
  ready: { label: '可取餐', badgeClass: 'status-badge--ready' },
  completed: { label: '已完成', badgeClass: 'status-badge--completed' },
  cancelled: { label: '已取消', badgeClass: 'status-badge--cancelled' }
};

const state = {
  mode: getBackendMode(),
  orders: [],
  filter: 'active',
  soundEnabled: true,
  unsubscribeOrders: null,
  unsubscribeBoard: null,
  board: { items: [], note: '', updatedAt: '' },
  draftBoardItems: [],
  audioCtx: null,
  flashedIds: new Set()
};

const els = {
  loginScreen: document.getElementById('loginScreen'),
  loginForm: document.getElementById('loginForm'),
  cloudLoginFields: document.getElementById('cloudLoginFields'),
  localLoginFields: document.getElementById('localLoginFields'),
  emailInput: document.getElementById('emailInput'),
  passwordInput: document.getElementById('passwordInput'),
  pinInput: document.getElementById('pinInput'),
  loginError: document.getElementById('loginError'),
  loginSubmitBtn: document.getElementById('loginSubmitBtn'),
  loginHint: document.getElementById('loginHint'),
  staffApp: document.getElementById('staffApp'),
  connIndicator: document.getElementById('connIndicator'),
  connText: document.getElementById('connText'),
  openBoardBtn: document.getElementById('openBoardBtn'),
  boardActiveCount: document.getElementById('boardActiveCount'),
  boardDialog: document.getElementById('boardDialog'),
  boardNoteInput: document.getElementById('boardNoteInput'),
  boardUpdatedHint: document.getElementById('boardUpdatedHint'),
  presetChips: document.getElementById('presetChips'),
  loadAllPresetsBtn: document.getElementById('loadAllPresetsBtn'),
  addCustomDessertForm: document.getElementById('addCustomDessertForm'),
  newDessertName: document.getElementById('newDessertName'),
  newDessertPrice: document.getElementById('newDessertPrice'),
  newDessertTag: document.getElementById('newDessertTag'),
  newDessertDesc: document.getElementById('newDessertDesc'),
  newDessertCanHeat: document.getElementById('newDessertCanHeat'),
  boardDraftCount: document.getElementById('boardDraftCount'),
  clearBoardDraftBtn: document.getElementById('clearBoardDraftBtn'),
  boardItemsList: document.getElementById('boardItemsList'),
  publishBoardBtn: document.getElementById('publishBoardBtn'),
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
  toast: document.getElementById('toast')
};

let toastTimer = null;

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, 2400);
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

/* ==========================================================================
   柔和咖啡廳新單提示音（Web Audio API）
   ========================================================================== */

function unlockAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!state.audioCtx) {
      state.audioCtx = new AudioCtx();
    }
    if (state.audioCtx.state === 'suspended') {
      state.audioCtx.resume();
    }
  } catch {
    // 忽略音效權限限制
  }
}

function playNewOrderChime() {
  if (!state.soundEnabled) return;
  try {
    unlockAudio();
    const ctx = state.audioCtx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 880.0];
    notes.forEach((freq, idx) => {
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
    // 忽略無法播放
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
  if (typeof state.unsubscribeBoard === 'function') {
    state.unsubscribeBoard();
    state.unsubscribeBoard = null;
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

  if (state.mode === 'firebase') {
    els.emailInput.focus();
  } else if (state.mode === 'local') {
    els.pinInput.value = '';
    els.pinInput.focus();
  }
}

async function enterDashboard() {
  els.loginScreen.classList.add('is-hidden');
  els.staffApp.classList.remove('is-hidden');
  setConnectionState(false, '連線中...');

  stopSubscription();
  state.unsubscribeOrders = await subscribeStaffOrders({
    onOrdersSnapshot: (list) => {
      state.orders = list;
      renderAll();
    },
    onNewOrder: (order) => {
      state.flashedIds.add(order.orderNo);
      setTimeout(() => state.flashedIds.delete(order.orderNo), 1600);
      renderAll();
      playNewOrderChime();
      showToast(`收到新訂單 ${order.orderNo}（${order.diningLabel}）`);
    },
    onConnectionChange: (online, text) => {
      setConnectionState(online, text);
    },
    onUnauthorized: () => {
      showLoginScreen('登入憑證已逾時或權限不足，請重新登入');
    }
  });

  state.unsubscribeBoard = await subscribeDessertBoard((board) => {
    state.board = board || { items: [], note: '', updatedAt: '' };
    const availableCount = (state.board.items || []).filter((i) => !i.soldOut).length;
    els.boardActiveCount.textContent = String(availableCount);
  });
}

async function handleMemberToggle(order) {
  const nextMember = !order.isMember;
  try {
    const updated = await updateStaffOrderMember(order, nextMember);
    const idx = state.orders.findIndex((o) => o.orderNo === order.orderNo);
    if (idx !== -1) {
      state.orders[idx] = updated;
      renderAll();
    }
    showToast(
      nextMember
        ? `${order.orderNo} 已認定來發會員（折抵 $${order.totals.totalQty * MEMBER_ITEM_DISCOUNT}）`
        : `${order.orderNo} 已取消會員折抵`
    );
  } catch (err) {
    if (err?.code === 401) {
      showLoginScreen('登入已過期，請重新登入');
      return;
    }
    showToast(err.message || '更新會員折抵失敗');
  }
}

async function handleStatusChange(order, newStatus) {
  try {
    const updated = await updateStaffOrderStatus(order, newStatus);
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
    if (counts[o.status] !== undefined) {
      counts[o.status] += 1;
    }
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
      ? `(${counts.pending} 筆新單) 來發咖啡｜員工接單系統`
      : '來發咖啡｜員工接單系統';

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

  card.innerHTML = `
    <div class="ticket-header">
      <div>
        <h2 class="ticket-no">${escapeHtml(order.orderNo)}</h2>
        <p class="ticket-dining">${escapeHtml(order.diningLabel)}${order.isMember ? '・已認定會員' : ''}</p>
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
        ${memberDiscountVal > 0 ? `<span class="ticket-discount-line">會員折 -${formatPrice(memberDiscountVal)}</span>` : ''}
      </span>
      <span class="ticket-total price-num">應收 ${formatPrice(order.totals.total)}</span>
    </div>

    <div class="ticket-actions">
      ${primaryBtnHtml}
      ${
        canToggleMember
          ? `<button type="button" class="ticket-member-btn${order.isMember ? ' is-member-active' : ''}" data-member>${
              order.isMember ? '已認定會員 ✓' : '認定會員'
            }</button>`
          : ''
      }
      <button type="button" class="secondary-btn ticket-sub-btn" data-print>列印</button>
      ${canCancel ? `<button type="button" class="ticket-cancel-btn" data-cancel>取消</button>` : ''}
    </div>
  `;

  const nextBtn = card.querySelector('[data-next]');
  if (nextBtn) {
    nextBtn.addEventListener('click', () => handleStatusChange(order, nextBtn.dataset.next));
  }

  const memberBtn = card.querySelector('[data-member]');
  if (memberBtn) {
    memberBtn.addEventListener('click', () => handleMemberToggle(order));
  }

  const cancelBtn = card.querySelector('[data-cancel]');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => handleStatusChange(order, 'cancelled'));
  }

  card.querySelector('[data-print]').addEventListener('click', () => printSingleTicket(order));
  return card;
}

function printSingleTicket(order) {
  els.printTicketRoot.innerHTML = `
    <div style="max-width:320px;margin:0 auto;font-family:var(--font-kai);color:#1a1816;">
      <div style="text-align:center;border-bottom:1px dashed #1a1816;padding-bottom:10px;margin-bottom:10px;">
        <div style="font-size:1.25rem;font-weight:700;letter-spacing:0.15em;">來發咖啡 出餐工作單</div>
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
    els.loginHint.textContent = '目前為本機伺服器模式・預設密碼 8888（填入 firebase-config.js 後自動切換雲端模式）';
  } else {
    els.cloudLoginFields.classList.add('is-hidden');
    els.localLoginFields.classList.add('is-hidden');
    els.loginSubmitBtn.disabled = true;
    els.loginError.textContent = '尚未填入 Firebase 設定：請依 DEPLOY_GITHUB_FIREBASE.md 步驟更新 firebase-config.js';
    els.loginError.classList.remove('is-hidden');
  }
}

/* ==========================================================================
   今日甜點小白板管理視窗
   ========================================================================== */

function openBoardDialog() {
  state.draftBoardItems = (state.board.items || []).map((it) => ({ ...it }));
  els.boardNoteInput.value = state.board.note || '';
  els.boardUpdatedHint.textContent = state.board.updatedAt
    ? `上次發布：${state.board.updatedAt}`
    : '今日尚未發布';
  renderBoardDraft();
  els.boardDialog.showModal();
}

function renderBoardDraft() {
  // 渲染常用甜點快速按鈕
  els.presetChips.innerHTML = '';
  for (const preset of DESSERT_PRESETS) {
    const exists = state.draftBoardItems.some((it) => it.id === preset.id || it.name === preset.name);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-chip${exists ? ' is-added' : ''}`;
    btn.disabled = exists;
    btn.textContent = exists ? `${preset.name}（已加入）` : `＋ ${preset.name} $${preset.price}`;
    btn.addEventListener('click', () => {
      state.draftBoardItems.push({ ...preset, soldOut: false });
      renderBoardDraft();
    });
    els.presetChips.appendChild(btn);
  }

  // 渲染白板目前項目
  els.boardDraftCount.textContent = String(state.draftBoardItems.length);
  els.boardItemsList.innerHTML = '';

  if (state.draftBoardItems.length === 0) {
    els.boardItemsList.innerHTML =
      '<div class="whiteboard-empty"><p>目前今日白板尚未加入任何甜點</p><p>可點擊上方常用甜點，或自行新增當日限定口味</p></div>';
    return;
  }

  state.draftBoardItems.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = `board-item-row${item.soldOut ? ' is-sold-out' : ''}`;
    row.innerHTML = `
      <div class="board-item-info">
        <div class="board-item-name">
          ${escapeHtml(item.name)}${item.tag ? ` [${escapeHtml(item.tag)}]` : ''}${item.canHeat ? '・可加熱' : ''}
        </div>
        ${item.description ? `<div class="board-item-desc">${escapeHtml(item.description)}</div>` : ''}
      </div>
      <div class="board-item-controls">
        <input type="number" class="board-price-edit" value="${Number(item.price) || 0}" min="0" max="9999" aria-label="修改售價" />
        <button type="button" class="soldout-toggle-btn${item.soldOut ? ' is-sold-out' : ''}" data-soldout>
          ${item.soldOut ? '已售完' : '供應中'}
        </button>
        <button type="button" class="cart-mini-btn cart-mini-btn--danger" data-del>移除</button>
      </div>
    `;

    row.querySelector('.board-price-edit').addEventListener('change', (e) => {
      state.draftBoardItems[idx].price = Math.max(0, Number(e.target.value) || 0);
    });
    row.querySelector('[data-soldout]').addEventListener('click', () => {
      state.draftBoardItems[idx].soldOut = !state.draftBoardItems[idx].soldOut;
      renderBoardDraft();
    });
    row.querySelector('[data-del]').addEventListener('click', () => {
      state.draftBoardItems.splice(idx, 1);
      renderBoardDraft();
    });

    els.boardItemsList.appendChild(row);
  });
}

async function publishBoard() {
  els.publishBoardBtn.disabled = true;
  els.publishBoardBtn.textContent = '發布中...';
  try {
    const saved = await saveDessertBoard({
      items: state.draftBoardItems,
      note: els.boardNoteInput.value.trim()
    });
    state.board = saved;
    const availableCount = (saved.items || []).filter((i) => !i.soldOut).length;
    els.boardActiveCount.textContent = String(availableCount);
    els.boardDialog.close();
    showToast(`已發布今日甜點白板（供應中 ${availableCount} 項）`);
  } catch (err) {
    if (err?.code === 401) {
      els.boardDialog.close();
      showLoginScreen('登入已過期，請重新登入');
      return;
    }
    showToast(err.message || '發布失敗，請確認 Firebase 安全規則已更新');
  } finally {
    els.publishBoardBtn.disabled = false;
    els.publishBoardBtn.textContent = '儲存並發布至點餐頁';
  }
}

/* ==========================================================================
   事件綁定與初始化
   ========================================================================== */

function initEvents() {
  els.openBoardBtn.addEventListener('click', openBoardDialog);

  els.loadAllPresetsBtn.addEventListener('click', () => {
    for (const preset of DESSERT_PRESETS) {
      if (!state.draftBoardItems.some((it) => it.id === preset.id || it.name === preset.name)) {
        state.draftBoardItems.push({ ...preset, soldOut: false });
      }
    }
    renderBoardDraft();
  });

  els.clearBoardDraftBtn.addEventListener('click', () => {
    state.draftBoardItems = [];
    renderBoardDraft();
  });

  els.addCustomDessertForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = els.newDessertName.value.trim();
    const price = Math.max(0, Number(els.newDessertPrice.value) || 0);
    if (!name) return;
    state.draftBoardItems.push({
      id: `wb-${Date.now()}`,
      name,
      price,
      tag: els.newDessertTag.value.trim(),
      description: els.newDessertDesc.value.trim(),
      canHeat: els.newDessertCanHeat.checked,
      soldOut: false
    });
    els.addCustomDessertForm.reset();
    renderBoardDraft();
    els.newDessertName.focus();
  });

  els.publishBoardBtn.addEventListener('click', publishBoard);

  els.boardDialog.addEventListener('click', (e) => {
    if (e.target === els.boardDialog) els.boardDialog.close();
  });
  els.boardDialog.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => els.boardDialog.close());
  });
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
      state.orders = await fetchTodayOrdersForStaff();
      renderAll();
      showToast('已同步最新訂單');
    } catch {
      showToast('同步失敗，請檢查網路連線');
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    await logoutStaff();
    showLoginScreen();
  });
}

async function init() {
  configureLoginFormUI();
  initEvents();
  updateClock();
  setInterval(updateClock, 1000);

  if (state.mode !== 'unconfigured') {
    const authed = await checkStaffSession();
    if (authed) {
      await enterDashboard();
      return;
    }
  }
  showLoginScreen();
}

init();
