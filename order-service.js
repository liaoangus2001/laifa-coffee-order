/**
 * 統一訂單與全菜單資料服務層（支援五家分店完全獨立資料空間與門市專屬優惠規則）
 * 1. Firebase 雲端模式：stores/{storeId}/settings/storeMenu、counters/{date}、orders/{orderId}
 * 2. 本機伺服器模式：/api/menu?store={storeId}、/api/orders?store={storeId} 等
 */

import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';
import {
  COFFEE_CATEGORIES,
  getDefaultMenuItemsForStore,
  getDefaultRoastAvailability
} from './menu-data.js';
import { getStoreById } from './stores.js';

const FIREBASE_VERSION = '11.6.0';
const LOCAL_STAFF_TOKEN_KEY = 'laifa_staff_token_v1';

let fbPromise = null;

export function getBackendMode() {
  if (isFirebaseConfigured()) return 'firebase';
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
    return 'local';
  }
  return 'unconfigured';
}

export function getDefaultStoreMenu(storeId = 'wall') {
  return {
    items: getDefaultMenuItemsForStore(storeId),
    roastAvailability: getDefaultRoastAvailability(storeId),
    pourOverBeans: [],
    pourOverNote: '',
    dessertNote: '',
    updatedAt: ''
  };
}

async function getFirebase() {
  if (!isFirebaseConfigured()) {
    throw new Error('尚未設定 Firebase，請先在 firebase-config.js 填入您的專案設定');
  }
  if (!fbPromise) {
    fbPromise = (async () => {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`)
      ]);
      const app = appMod.getApps().length
        ? appMod.getApp()
        : appMod.initializeApp(firebaseConfig);
      const auth = authMod.getAuth(app);
      const db = fsMod.getFirestore(app);
      return { app, auth, db, authMod, fsMod };
    })();
  }
  return fbPromise;
}

function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateTime(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${y}/${m}/${d} ${hh}:${mm}:${ss}`;
}

function isStaffUser(user) {
  if (!user || user.isAnonymous) return false;
  return user.providerData?.some((p) => p.providerId === 'password') || Boolean(user.email);
}

function normalizeStoreMenuDoc(storeId, raw) {
  if (!raw || !Array.isArray(raw.items)) {
    return getDefaultStoreMenu(storeId);
  }
  const defaultRoasts = getDefaultRoastAvailability(storeId);
  const roastAvailability = {
    淺焙: raw.roastAvailability?.淺焙 !== undefined ? Boolean(raw.roastAvailability.淺焙) : defaultRoasts.淺焙,
    中焙: raw.roastAvailability?.中焙 !== undefined ? Boolean(raw.roastAvailability.中焙) : defaultRoasts.中焙,
    深焙: raw.roastAvailability?.深焙 !== undefined ? Boolean(raw.roastAvailability.深焙) : defaultRoasts.深焙
  };

  return {
    items: raw.items.map((it) => {
      const category = it.category || 'black';
      const isDrink = category !== 'dessert' && category !== 'food';
      const isCoffee = Boolean(it.isCoffee) || COFFEE_CATEGORIES.has(category);
      // 全門市規則：所有咖啡皆不可調整甜度
      const sugarMode = isCoffee
        ? 'none'
        : it.sugarMode === 'fixed'
          ? 'fixed'
          : it.sugarMode === 'none'
            ? 'none'
            : 'adjustable';
      const normalized = {
        ...it,
        category,
        isDrink,
        isCoffee,
        price: Number(it.price) || 0,
        soldOut: Boolean(it.soldOut)
      };
      if (Array.isArray(it.sizes) && it.sizes.length) {
        normalized.sizes = it.sizes.map((s) => ({
          label: String(s.label || ''),
          price: Number(s.price) || 0
        }));
      }
      if (Array.isArray(it.choices) && it.choices.length) {
        normalized.choices = it.choices.map((c) => String(c));
        normalized.choicesLabel = it.choicesLabel || '口味選擇';
      }
      if (isDrink) {
        normalized.temps = Array.isArray(it.temps) && it.temps.length ? it.temps : ['hot', 'iced'];
        normalized.defaultTemp = normalized.temps.includes(it.defaultTemp)
          ? it.defaultTemp
          : normalized.temps[0];
        normalized.iceAdjustable = it.iceAdjustable !== false;
        normalized.fixedIceLabel = String(it.fixedIceLabel || '');
        normalized.sugarMode = sugarMode;
        normalized.defaultSugar = String(it.defaultSugar || '無糖');
        normalized.fixedSugarLabel = String(it.fixedSugarLabel || '甜度固定');
        normalized.allowAddons = Array.isArray(it.allowAddons) ? it.allowAddons : [];
        normalized.roastSelectable = Boolean(it.roastSelectable);
      } else if (category === 'dessert') {
        normalized.canHeat = Boolean(it.canHeat);
        normalized.defaultHeat = it.canHeat ? '微烤加熱' : '';
      }
      return normalized;
    }),
    roastAvailability,
    pourOverBeans: Array.isArray(raw.pourOverBeans)
      ? raw.pourOverBeans.map((b, idx) => ({
          id: b.id || `bean-${idx + 1}`,
          name: String(b.name || '').trim(),
          roast: String(b.roast || '').trim(),
          price: Math.max(0, Number(b.price) || 0),
          note: String(b.note || '').trim(),
          soldOut: Boolean(b.soldOut)
        }))
      : [],
    pourOverNote: raw.pourOverNote || '',
    dessertNote: raw.dessertNote || '',
    updatedAt: raw.updatedAt || ''
  };
}

/**
 * 依各分店規則計算訂單金額：
 * - 外帶飲品折抵：依 store.takeoutDrinkDiscount（鶯店為 0，其餘四店為 20）
 * - 門市認定優惠：
 *   - 鶯店（美術館票根）：僅折抵飲品，每杯折 10 元（drinkQty * 10）
 *   - 其餘四店（來發會員）：全品項每件折 10 元（totalQty * 10）
 */
export function recalculateOrderTotals(items, diningMode, isDiscountVerified, storeId = 'wall') {
  const store = getStoreById(storeId);
  const takeoutUnitDiscount = Number(store?.takeoutDrinkDiscount ?? 20);
  const policy = store?.discountPolicy || { perUnit: 'item', amount: 10 };

  let subtotal = 0;
  let totalQty = 0;
  let drinkQty = 0;
  for (const it of items) {
    const qty = Math.max(1, Number(it.qty) || 1);
    const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
    subtotal += unitPrice * qty;
    totalQty += qty;
    if (it.isDrink !== false) {
      drinkQty += qty;
    }
  }
  const takeoutDiscount = diningMode === 'takeout' ? drinkQty * takeoutUnitDiscount : 0;
  const discountUnits = policy.perUnit === 'drink' ? drinkQty : totalQty;
  const memberDiscount = isDiscountVerified ? discountUnits * Number(policy.amount || 10) : 0;
  const total = Math.max(0, subtotal - takeoutDiscount - memberDiscount);
  return { subtotal, takeoutDiscount, memberDiscount, total, totalQty, drinkQty };
}

/* ==========================================================================
   各分店獨立全菜單、焙度開關與今日甜點白板 API
   ========================================================================== */

export async function fetchStoreMenu(storeId) {
  const mode = getBackendMode();
  if (mode === 'local') {
    try {
      const res = await fetch(`/api/menu?store=${encodeURIComponent(storeId)}`);
      if (res.ok) return normalizeStoreMenuDoc(storeId, await res.json());
    } catch {
      // 降級預設菜單
    }
    return getDefaultStoreMenu(storeId);
  }

  if (mode === 'firebase') {
    try {
      const { db, fsMod } = await getFirebase();
      const snap = await fsMod.getDoc(fsMod.doc(db, 'stores', storeId, 'settings', 'storeMenu'));
      if (snap.exists()) {
        return normalizeStoreMenuDoc(storeId, snap.data());
      }
    } catch {
      // 降級預設菜單
    }
  }
  return getDefaultStoreMenu(storeId);
}

export async function subscribeStoreMenu(storeId, onMenuChange) {
  const mode = getBackendMode();
  if (mode === 'firebase') {
    try {
      const { db, fsMod } = await getFirebase();
      return fsMod.onSnapshot(
        fsMod.doc(db, 'stores', storeId, 'settings', 'storeMenu'),
        (snap) => {
          if (snap.exists()) {
            onMenuChange(normalizeStoreMenuDoc(storeId, snap.data()));
          } else {
            onMenuChange(getDefaultStoreMenu(storeId));
          }
        },
        () => {
          onMenuChange(getDefaultStoreMenu(storeId));
        }
      );
    } catch {
      onMenuChange(getDefaultStoreMenu(storeId));
      return () => {};
    }
  }

  if (mode === 'local') {
    const sync = async () => {
      onMenuChange(await fetchStoreMenu(storeId));
    };
    await sync();
    const timer = setInterval(sync, 6000);
    return () => clearInterval(timer);
  }

  onMenuChange(getDefaultStoreMenu(storeId));
  return () => {};
}

export async function saveStoreMenu(storeId, menuPayload) {
  const mode = getBackendMode();
  const updatedAt = formatDateTime(new Date()).slice(0, 16);
  const defaultRoasts = getDefaultRoastAvailability(storeId);
  const roastAvailability = {
    淺焙:
      menuPayload.roastAvailability?.淺焙 !== undefined
        ? Boolean(menuPayload.roastAvailability.淺焙)
        : defaultRoasts.淺焙,
    中焙:
      menuPayload.roastAvailability?.中焙 !== undefined
        ? Boolean(menuPayload.roastAvailability.中焙)
        : defaultRoasts.中焙,
    深焙:
      menuPayload.roastAvailability?.深焙 !== undefined
        ? Boolean(menuPayload.roastAvailability.深焙)
        : defaultRoasts.深焙
  };

  const cleanPayload = {
    storeId,
    roastAvailability,
    pourOverBeans: (menuPayload.pourOverBeans || [])
      .map((b, idx) => ({
        id: b.id || `bean-${Date.now()}-${idx}`,
        name: String(b.name || '').trim(),
        roast: String(b.roast || '').trim(),
        price: Math.max(0, Number(b.price) || 0),
        note: String(b.note || '').trim(),
        soldOut: Boolean(b.soldOut)
      }))
      .filter((b) => b.name),
    pourOverNote: String(menuPayload.pourOverNote || '').trim(),
    items: (menuPayload.items || []).map((it, idx) => {
      const category = it.category || 'black';
      const isDrink = category !== 'dessert' && category !== 'food';
      const isCoffee = Boolean(it.isCoffee) || COFFEE_CATEGORIES.has(category);
      const base = {
        id: it.id || `item-${Date.now()}-${idx}`,
        category,
        name: String(it.name || '').trim(),
        price: Math.max(0, Number(it.price) || 0),
        isDrink,
        isCoffee,
        tag: String(it.tag || '').trim(),
        description: String(it.description || '').trim(),
        soldOut: Boolean(it.soldOut)
      };
      if (Array.isArray(it.sizes) && it.sizes.length) {
        base.sizes = it.sizes.map((s) => ({
          label: String(s.label || ''),
          price: Math.max(0, Number(s.price) || 0)
        }));
      }
      if (Array.isArray(it.choices) && it.choices.length) {
        base.choices = it.choices.map((c) => String(c));
        base.choicesLabel = String(it.choicesLabel || '口味選擇');
      }
      if (isDrink) {
        const temps = Array.isArray(it.temps) && it.temps.length ? it.temps : ['hot', 'iced'];
        return {
          ...base,
          temps,
          defaultTemp: temps.includes(it.defaultTemp) ? it.defaultTemp : temps[0],
          iceAdjustable: it.iceAdjustable !== false,
          fixedIceLabel: String(it.fixedIceLabel || ''),
          sugarMode: isCoffee ? 'none' : it.sugarMode === 'fixed' ? 'fixed' : it.sugarMode === 'none' ? 'none' : 'adjustable',
          defaultSugar: String(it.defaultSugar || '無糖'),
          fixedSugarLabel: String(it.fixedSugarLabel || '甜度固定'),
          allowAddons: Array.isArray(it.allowAddons) ? it.allowAddons : [],
          roastSelectable: Boolean(it.roastSelectable)
        };
      }
      if (category === 'dessert') {
        return {
          ...base,
          canHeat: Boolean(it.canHeat),
          defaultHeat: it.canHeat ? '微烤加熱' : ''
        };
      }
      return base;
    }),
    dessertNote: String(menuPayload.dessertNote || '').trim(),
    updatedAt
  };

  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    const res = await fetch(`/api/staff/menu?store=${encodeURIComponent(storeId)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(cleanPayload)
    });
    if (res.status === 401) {
      const err = new Error('UNAUTHORIZED');
      err.code = 401;
      throw err;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '儲存菜單失敗');
    return normalizeStoreMenuDoc(storeId, data);
  }

  const { db, fsMod } = await getFirebase();
  await fsMod.setDoc(fsMod.doc(db, 'stores', storeId, 'settings', 'storeMenu'), cleanPayload);
  return normalizeStoreMenuDoc(storeId, cleanPayload);
}

/* ==========================================================================
   顧客端下單與查詢 API（依分店獨立隔離）
   ========================================================================== */

export async function placeCustomerOrder(storeId, payload) {
  const mode = getBackendMode();
  if (mode === 'unconfigured') {
    throw new Error('系統尚未完成 Firebase 設定，請聯繫門市管理員');
  }

  if (mode === 'local') {
    const res = await fetch(`/api/orders?store=${encodeURIComponent(storeId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '送出訂單失敗');
    return data;
  }

  const store = getStoreById(storeId);
  const prefix = store?.orderPrefix || 'LF';

  const { auth, db, authMod, fsMod } = await getFirebase();
  if (!auth.currentUser) {
    await authMod.signInAnonymously(auth);
  }
  const uid = auth.currentUser.uid;
  const now = new Date();
  const businessDate = getLocalDateStr(now);
  const createdAt = formatDateTime(now);
  const createdAtMs = now.getTime();

  const counterRef = fsMod.doc(db, 'stores', storeId, 'counters', businessDate);
  const orderRef = fsMod.doc(fsMod.collection(db, 'stores', storeId, 'orders'));

  const createdOrder = await fsMod.runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const nextSeq = snap.exists() ? Number(snap.data().seq || 0) + 1 : 1;
    const orderNo = `${prefix}-${String(nextSeq).padStart(3, '0')}`;
    const totals = recalculateOrderTotals(payload.items, payload.diningMode, false, storeId);

    const orderDoc = {
      storeId,
      storeName: store?.name || '',
      orderNo,
      customerUid: uid,
      businessDate,
      createdAt,
      updatedAt: createdAt,
      createdAtMs,
      status: 'pending',
      diningMode: payload.diningMode,
      tableNo: payload.tableNo || '',
      customerName: payload.customerName || '',
      diningLabel: payload.diningLabel,
      isMember: false,
      note: payload.note || '',
      items: payload.items,
      totals
    };

    tx.set(counterRef, { seq: nextSeq });
    tx.set(orderRef, orderDoc);
    return { docId: orderRef.id, ...orderDoc };
  });

  return createdOrder;
}

export async function fetchCustomerOrderSnapshot(storeId, order) {
  const mode = getBackendMode();
  if (mode === 'local') {
    if (!order?.orderNo || !order?.receiptToken) return null;
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.orderNo)}/status?store=${encodeURIComponent(storeId)}&token=${encodeURIComponent(order.receiptToken)}`
      );
      if (res.status === 404) return { deleted: true };
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  if (mode === 'firebase' && order?.docId) {
    try {
      const { auth, db, authMod, fsMod } = await getFirebase();
      if (!auth.currentUser) await authMod.signInAnonymously(auth);
      const snap = await fsMod.getDoc(fsMod.doc(db, 'stores', storeId, 'orders', order.docId));
      if (!snap.exists()) return { deleted: true };
      return { docId: snap.id, ...snap.data() };
    } catch {
      return null;
    }
  }
  return null;
}

export async function subscribeCustomerOrderStatus(storeId, order, onOrderUpdate) {
  const mode = getBackendMode();
  if (mode === 'firebase' && order?.docId) {
    try {
      const { auth, db, authMod, fsMod } = await getFirebase();
      if (!auth.currentUser) await authMod.signInAnonymously(auth);
      return fsMod.onSnapshot(
        fsMod.doc(db, 'stores', storeId, 'orders', order.docId),
        (snap) => {
          if (snap.exists()) onOrderUpdate({ docId: snap.id, ...snap.data() });
          else onOrderUpdate({ deleted: true });
        },
        () => {}
      );
    } catch {
      return () => {};
    }
  }

  const timer = setInterval(async () => {
    const latest = await fetchCustomerOrderSnapshot(storeId, order);
    if (latest) onOrderUpdate(latest);
  }, 4000);
  return () => clearInterval(timer);
}

/* ==========================================================================
   員工端登入、各分店獨立訂單查詢、修改與刪除 API
   ========================================================================== */

export async function checkStaffSession(storeId) {
  const mode = getBackendMode();
  if (mode === 'unconfigured') return false;

  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    if (!token) return false;
    try {
      const res = await fetch(`/api/staff/orders?store=${encodeURIComponent(storeId)}&scope=today`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) return true;
    } catch {
      // 忽略
    }
    sessionStorage.removeItem(LOCAL_STAFF_TOKEN_KEY);
    return false;
  }

  const { auth, authMod } = await getFirebase();
  return new Promise((resolve) => {
    const unsub = authMod.onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(isStaffUser(user));
    });
  });
}

export async function loginStaff({ email, password, pin }) {
  const mode = getBackendMode();
  if (mode === 'unconfigured') {
    throw new Error('尚未設定 Firebase，請先在 firebase-config.js 填入您的專案設定');
  }

  if (mode === 'local') {
    const res = await fetch('/api/staff/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '員工密碼錯誤');
    sessionStorage.setItem(LOCAL_STAFF_TOKEN_KEY, data.token);
    return { email: '門市員工' };
  }

  const { auth, authMod } = await getFirebase();
  try {
    const cred = await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
    return { email: cred.user.email || '門市員工' };
  } catch (err) {
    const code = err?.code || '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-email'
    ) {
      throw new Error('員工帳號或密碼錯誤，請重新輸入');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('嘗試次數過多，請稍後再試');
    }
    throw new Error(`登入失敗（${code || err.message}）`);
  }
}

export async function logoutStaff() {
  const mode = getBackendMode();
  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    sessionStorage.removeItem(LOCAL_STAFF_TOKEN_KEY);
    if (token) {
      try {
        await fetch('/api/staff/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` }
        });
      } catch {
        // 忽略
      }
    }
    return;
  }

  if (mode === 'firebase') {
    const { auth, authMod } = await getFirebase();
    await authMod.signOut(auth);
  }
}

export async function fetchTodayOrdersForStaff(storeId) {
  const mode = getBackendMode();
  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    const res = await fetch(`/api/staff/orders?store=${encodeURIComponent(storeId)}&scope=today`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.status === 401) {
      const err = new Error('UNAUTHORIZED');
      err.code = 401;
      throw err;
    }
    const data = await res.json();
    return data.orders || [];
  }

  const { db, fsMod } = await getFirebase();
  const today = getLocalDateStr();
  const q = fsMod.query(
    fsMod.collection(db, 'stores', storeId, 'orders'),
    fsMod.where('businessDate', '==', today)
  );
  const snap = await fsMod.getDocs(q);
  const list = snap.docs.map((d) => ({
    id: d.data().createdAtMs || 0,
    docId: d.id,
    ...d.data()
  }));
  list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  return list;
}

export async function subscribeStaffOrders(
  storeId,
  { onOrdersSnapshot, onNewOrder, onConnectionChange, onUnauthorized }
) {
  const mode = getBackendMode();

  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    let ordersMap = new Map();

    const syncAll = async () => {
      try {
        const list = await fetchTodayOrdersForStaff(storeId);
        ordersMap = new Map(list.map((o) => [o.orderNo, o]));
        onOrdersSnapshot(list);
      } catch (err) {
        if (err.code === 401) onUnauthorized?.();
        else onConnectionChange(false, '同步失敗');
      }
    };

    await syncAll();

    const es = new EventSource(
      `/api/staff/events?store=${encodeURIComponent(storeId)}&token=${encodeURIComponent(token)}`
    );
    es.addEventListener('connected', () => onConnectionChange(true, '即時連線中'));
    es.addEventListener('new_order', (e) => {
      try {
        const order = JSON.parse(e.data);
        if (order.storeId && order.storeId !== storeId) return;
        ordersMap.set(order.orderNo, order);
        onOrdersSnapshot([...ordersMap.values()].sort((a, b) => (b.id || 0) - (a.id || 0)));
        onNewOrder(order);
      } catch {
        syncAll();
      }
    });
    es.addEventListener('order_updated', (e) => {
      try {
        const order = JSON.parse(e.data);
        if (order.storeId && order.storeId !== storeId) return;
        ordersMap.set(order.orderNo, order);
        onOrdersSnapshot([...ordersMap.values()].sort((a, b) => (b.id || 0) - (a.id || 0)));
      } catch {
        syncAll();
      }
    });
    es.addEventListener('order_deleted', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.storeId && data.storeId !== storeId) return;
        ordersMap.delete(data.orderNo);
        onOrdersSnapshot([...ordersMap.values()].sort((a, b) => (b.id || 0) - (a.id || 0)));
      } catch {
        syncAll();
      }
    });
    es.onerror = () => onConnectionChange(false, '重新連線中...');

    const pollTimer = setInterval(syncAll, 8000);
    return () => {
      es.close();
      clearInterval(pollTimer);
    };
  }

  const { db, fsMod } = await getFirebase();
  const today = getLocalDateStr();
  const q = fsMod.query(
    fsMod.collection(db, 'stores', storeId, 'orders'),
    fsMod.where('businessDate', '==', today)
  );

  let isInitialLoad = true;
  const knownIds = new Set();

  const unsub = fsMod.onSnapshot(
    q,
    (snapshot) => {
      onConnectionChange(true, '雲端即時連線中');
      const list = snapshot.docs.map((d) => ({
        id: d.data().createdAtMs || 0,
        docId: d.id,
        ...d.data()
      }));
      list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onOrdersSnapshot(list);

      if (isInitialLoad) {
        for (const item of list) knownIds.add(item.docId);
        isInitialLoad = false;
      } else {
        for (const item of list) {
          if (!knownIds.has(item.docId)) {
            knownIds.add(item.docId);
            if (item.status === 'pending') onNewOrder(item);
          }
        }
      }
    },
    (err) => {
      if (err?.code === 'permission-denied') onUnauthorized?.();
      else onConnectionChange(false, '連線異常，重試中...');
    }
  );

  return unsub;
}

export async function updateStaffOrder(storeId, order, changes) {
  const mode = getBackendMode();

  const nextDiningMode = changes.diningMode ?? order.diningMode;
  const nextTableNo = changes.tableNo !== undefined ? String(changes.tableNo).trim() : (order.tableNo || '');
  const nextCustomerName =
    changes.customerName !== undefined ? String(changes.customerName).trim() : (order.customerName || '');
  const nextDiningLabel =
    nextDiningMode === 'dine-in'
      ? `內用（桌號 ${nextTableNo || 'A1'}）`
      : nextCustomerName
        ? `外帶（${nextCustomerName}）`
        : '外帶';
  const nextIsMember = changes.isMember !== undefined ? Boolean(changes.isMember) : Boolean(order.isMember);
  const nextStatus = changes.status ?? order.status;
  const nextNote = changes.note !== undefined ? String(changes.note).trim() : (order.note || '');
  const nextItems = (changes.items ?? order.items).map((it) => {
    const qty = Math.max(1, Number(it.qty) || 1);
    const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
    return {
      itemId: it.itemId || '',
      name: String(it.name || '').trim() || '自訂品項',
      isDrink: it.isDrink !== false,
      spec: String(it.spec || '').trim(),
      note: String(it.note || '').trim(),
      qty,
      unitPrice,
      lineTotal: unitPrice * qty
    };
  });

  if (nextItems.length === 0) {
    throw new Error('訂單至少須保留一項餐點（若要整筆移除請使用刪除訂單）');
  }

  const nextTotals = recalculateOrderTotals(nextItems, nextDiningMode, nextIsMember, storeId);
  const updatedAt = formatDateTime(new Date());

  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    const res = await fetch(
      `/api/staff/orders/${encodeURIComponent(order.orderNo)}?store=${encodeURIComponent(storeId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          status: nextStatus,
          diningMode: nextDiningMode,
          tableNo: nextTableNo,
          customerName: nextCustomerName,
          isMember: nextIsMember,
          note: nextNote,
          items: nextItems
        })
      }
    );
    if (res.status === 401) {
      const err = new Error('UNAUTHORIZED');
      err.code = 401;
      throw err;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '更新訂單失敗');
    return data;
  }

  const { db, fsMod } = await getFirebase();
  const ref = fsMod.doc(db, 'stores', storeId, 'orders', order.docId);
  const patchDoc = {
    status: nextStatus,
    diningMode: nextDiningMode,
    tableNo: nextTableNo,
    customerName: nextCustomerName,
    diningLabel: nextDiningLabel,
    isMember: nextIsMember,
    note: nextNote,
    items: nextItems,
    totals: nextTotals,
    updatedAt
  };
  await fsMod.updateDoc(ref, patchDoc);
  return { ...order, ...patchDoc };
}

export async function updateStaffOrderStatus(storeId, order, newStatus) {
  return updateStaffOrder(storeId, order, { status: newStatus });
}

export async function updateStaffOrderMember(storeId, order, isMember) {
  return updateStaffOrder(storeId, order, { isMember });
}

export async function deleteStaffOrder(storeId, order) {
  const mode = getBackendMode();
  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    const res = await fetch(
      `/api/staff/orders/${encodeURIComponent(order.orderNo)}?store=${encodeURIComponent(storeId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }
    );
    if (res.status === 401) {
      const err = new Error('UNAUTHORIZED');
      err.code = 401;
      throw err;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '刪除訂單失敗');
    return data;
  }

  const { db, fsMod } = await getFirebase();
  await fsMod.deleteDoc(fsMod.doc(db, 'stores', storeId, 'orders', order.docId));
  return { deleted: true, orderNo: order.orderNo };
}
