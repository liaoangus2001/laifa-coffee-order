/**
 * 統一訂單資料服務層（自動支援兩種執行模式）
 * 1. Firebase 雲端模式（GitHub Pages 免費架設首選）：使用 Firebase Auth + Firestore 即時推播
 * 2. 本機伺服器模式（未填寫 firebase-config.js 且於 localhost 執行時）：使用 server.py + SQLite + SSE
 */

import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';
import { MEMBER_ITEM_DISCOUNT } from './menu-data.js';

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

/* ==========================================================================
   顧客端 API
   ========================================================================== */

export async function placeCustomerOrder(payload) {
  const mode = getBackendMode();
  if (mode === 'unconfigured') {
    throw new Error('系統尚未完成 Firebase 設定，請聯繫門市管理員');
  }

  if (mode === 'local') {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || '送出訂單失敗');
    }
    return data;
  }

  // Firebase Firestore 雲端模式
  const { auth, db, authMod, fsMod } = await getFirebase();
  if (!auth.currentUser) {
    await authMod.signInAnonymously(auth);
  }
  const uid = auth.currentUser.uid;
  const now = new Date();
  const businessDate = getLocalDateStr(now);
  const createdAt = formatDateTime(now);
  const createdAtMs = now.getTime();

  const counterRef = fsMod.doc(db, 'counters', businessDate);
  const orderRef = fsMod.doc(fsMod.collection(db, 'orders'));

  const createdOrder = await fsMod.runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const nextSeq = snap.exists() ? Number(snap.data().seq || 0) + 1 : 1;
    const orderNo = `LF-${String(nextSeq).padStart(3, '0')}`;

    const orderDoc = {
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
      // 會員由員工端認定，顧客送單時強制為 false
      isMember: false,
      note: payload.note || '',
      items: payload.items,
      totals: {
        ...payload.totals,
        memberDiscount: 0,
        total: Math.max(0, (payload.totals?.subtotal || 0) - (payload.totals?.takeoutDiscount || 0))
      }
    };

    tx.set(counterRef, { seq: nextSeq });
    tx.set(orderRef, orderDoc);
    return { docId: orderRef.id, ...orderDoc };
  });

  return createdOrder;
}

export async function fetchCustomerOrderSnapshot(order) {
  const mode = getBackendMode();
  if (mode === 'local') {
    if (!order?.orderNo || !order?.receiptToken) return null;
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.orderNo)}/status?token=${encodeURIComponent(order.receiptToken)}`
      );
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  if (mode === 'firebase' && order?.docId) {
    try {
      const { auth, db, authMod, fsMod } = await getFirebase();
      if (!auth.currentUser) {
        await authMod.signInAnonymously(auth);
      }
      const snap = await fsMod.getDoc(fsMod.doc(db, 'orders', order.docId));
      if (snap.exists()) {
        return { docId: snap.id, ...snap.data() };
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function subscribeCustomerOrderStatus(order, onOrderUpdate) {
  const mode = getBackendMode();
  if (mode === 'firebase' && order?.docId) {
    try {
      const { auth, db, authMod, fsMod } = await getFirebase();
      if (!auth.currentUser) {
        await authMod.signInAnonymously(auth);
      }
      return fsMod.onSnapshot(
        fsMod.doc(db, 'orders', order.docId),
        (snap) => {
          if (snap.exists()) {
            onOrderUpdate({ docId: snap.id, ...snap.data() });
          }
        },
        () => {}
      );
    } catch {
      return () => {};
    }
  }

  // 本機模式以定時輪詢更新
  const timer = setInterval(async () => {
    const latest = await fetchCustomerOrderSnapshot(order);
    if (latest) {
      onOrderUpdate(latest);
    }
  }, 4000);
  return () => clearInterval(timer);
}

/* ==========================================================================
   今日甜點小白板 API（顧客讀取、員工發布）
   ========================================================================== */

export async function fetchDessertBoard() {
  const mode = getBackendMode();
  if (mode === 'local') {
    try {
      const res = await fetch('/api/board');
      if (res.ok) return await res.json();
    } catch {
      // 忽略連線失敗
    }
    return { items: [], note: '', updatedAt: '' };
  }

  if (mode === 'firebase') {
    try {
      const { db, fsMod } = await getFirebase();
      const snap = await fsMod.getDoc(fsMod.doc(db, 'settings', 'dessertBoard'));
      if (snap.exists()) {
        const d = snap.data();
        return {
          items: Array.isArray(d.items) ? d.items : [],
          note: d.note || '',
          updatedAt: d.updatedAt || ''
        };
      }
    } catch {
      // 忽略尚未建立白板或離線
    }
  }
  return { items: [], note: '', updatedAt: '' };
}

export async function subscribeDessertBoard(onBoardChange) {
  const mode = getBackendMode();
  if (mode === 'firebase') {
    try {
      const { db, fsMod } = await getFirebase();
      return fsMod.onSnapshot(
        fsMod.doc(db, 'settings', 'dessertBoard'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            onBoardChange({
              items: Array.isArray(d.items) ? d.items : [],
              note: d.note || '',
              updatedAt: d.updatedAt || ''
            });
          } else {
            onBoardChange({ items: [], note: '', updatedAt: '' });
          }
        },
        () => {
          onBoardChange({ items: [], note: '', updatedAt: '' });
        }
      );
    } catch {
      return () => {};
    }
  }

  if (mode === 'local') {
    const sync = async () => {
      const board = await fetchDessertBoard();
      onBoardChange(board);
    };
    await sync();
    const timer = setInterval(sync, 6000);
    return () => clearInterval(timer);
  }

  return () => {};
}

export async function saveDessertBoard(board) {
  const mode = getBackendMode();
  const updatedAt = formatDateTime(new Date()).slice(0, 16);
  const cleanPayload = {
    items: (board.items || []).map((it, idx) => ({
      id: it.id || `wb-${Date.now()}-${idx}`,
      name: String(it.name || '').trim(),
      price: Math.max(0, Number(it.price) || 0),
      tag: String(it.tag || '').trim(),
      description: String(it.description || '').trim(),
      canHeat: Boolean(it.canHeat),
      soldOut: Boolean(it.soldOut)
    })),
    note: String(board.note || '').trim(),
    updatedAt
  };

  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    const res = await fetch('/api/staff/board', {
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
    if (!res.ok) throw new Error(data.error || '儲存甜點白板失敗');
    return data;
  }

  const { db, fsMod } = await getFirebase();
  await fsMod.setDoc(fsMod.doc(db, 'settings', 'dessertBoard'), cleanPayload);
  return cleanPayload;
}

/* ==========================================================================
   員工端 API
   ========================================================================== */

export async function checkStaffSession() {
  const mode = getBackendMode();
  if (mode === 'unconfigured') return false;

  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    if (!token) return false;
    try {
      const res = await fetch('/api/staff/orders?scope=today', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) return true;
    } catch {
      // 驗證失敗
    }
    sessionStorage.removeItem(LOCAL_STAFF_TOKEN_KEY);
    return false;
  }

  // Firebase Auth 檢查是否已使用員工 Email/Password 登入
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
    if (!res.ok) {
      throw new Error(data.error || '員工密碼錯誤');
    }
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
        // 忽略錯誤
      }
    }
    return;
  }

  if (mode === 'firebase') {
    const { auth, authMod } = await getFirebase();
    await authMod.signOut(auth);
  }
}

export async function fetchTodayOrdersForStaff() {
  const mode = getBackendMode();
  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    const res = await fetch('/api/staff/orders?scope=today', {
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
    fsMod.collection(db, 'orders'),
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

export async function subscribeStaffOrders({
  onOrdersSnapshot,
  onNewOrder,
  onConnectionChange,
  onUnauthorized
}) {
  const mode = getBackendMode();

  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    let ordersMap = new Map();

    const syncAll = async () => {
      try {
        const list = await fetchTodayOrdersForStaff();
        ordersMap = new Map(list.map((o) => [o.orderNo, o]));
        onOrdersSnapshot(list);
      } catch (err) {
        if (err.code === 401) {
          onUnauthorized?.();
        } else {
          onConnectionChange(false, '同步失敗');
        }
      }
    };

    await syncAll();

    const es = new EventSource(`/api/staff/events?token=${encodeURIComponent(token)}`);
    es.addEventListener('connected', () => {
      onConnectionChange(true, '即時連線中');
    });
    es.addEventListener('new_order', (e) => {
      try {
        const order = JSON.parse(e.data);
        ordersMap.set(order.orderNo, order);
        const list = [...ordersMap.values()].sort((a, b) => (b.id || 0) - (a.id || 0));
        onOrdersSnapshot(list);
        onNewOrder(order);
      } catch {
        syncAll();
      }
    });
    es.addEventListener('order_updated', (e) => {
      try {
        const order = JSON.parse(e.data);
        ordersMap.set(order.orderNo, order);
        const list = [...ordersMap.values()].sort((a, b) => (b.id || 0) - (a.id || 0));
        onOrdersSnapshot(list);
      } catch {
        syncAll();
      }
    });
    es.onerror = () => {
      onConnectionChange(false, '重新連線中...');
    };

    const pollTimer = setInterval(syncAll, 8000);
    return () => {
      es.close();
      clearInterval(pollTimer);
    };
  }

  // Firebase Firestore 即時監聽（無需複合索引）
  const { db, fsMod } = await getFirebase();
  const today = getLocalDateStr();
  const q = fsMod.query(
    fsMod.collection(db, 'orders'),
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
            if (item.status === 'pending') {
              onNewOrder(item);
            }
          }
        }
      }
    },
    (err) => {
      if (err?.code === 'permission-denied') {
        onUnauthorized?.();
      } else {
        onConnectionChange(false, '連線異常，重試中...');
      }
    }
  );

  return unsub;
}

export async function updateStaffOrderStatus(order, newStatus) {
  const mode = getBackendMode();
  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    const res = await fetch(`/api/staff/orders/${encodeURIComponent(order.orderNo)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ status: newStatus })
    });
    if (res.status === 401) {
      const err = new Error('UNAUTHORIZED');
      err.code = 401;
      throw err;
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || '更新狀態失敗');
    }
    return data;
  }

  const { db, fsMod } = await getFirebase();
  const ref = fsMod.doc(db, 'orders', order.docId);
  const updatedAt = formatDateTime(new Date());
  await fsMod.updateDoc(ref, {
    status: newStatus,
    updatedAt
  });
  return { ...order, status: newStatus, updatedAt };
}

export async function updateStaffOrderMember(order, isMember) {
  const mode = getBackendMode();
  if (mode === 'local') {
    const token = sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY) || '';
    const res = await fetch(`/api/staff/orders/${encodeURIComponent(order.orderNo)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ isMember: Boolean(isMember) })
    });
    if (res.status === 401) {
      const err = new Error('UNAUTHORIZED');
      err.code = 401;
      throw err;
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || '更新會員狀態失敗');
    }
    return data;
  }

  const { db, fsMod } = await getFirebase();
  const ref = fsMod.doc(db, 'orders', order.docId);
  const updatedAt = formatDateTime(new Date());
  const subtotal = Number(order.totals?.subtotal || 0);
  const takeoutDiscount = Number(order.totals?.takeoutDiscount || 0);
  const totalQty = Number(order.totals?.totalQty || 0);
  const memberDiscount = isMember ? totalQty * MEMBER_ITEM_DISCOUNT : 0;
  const total = Math.max(0, subtotal - takeoutDiscount - memberDiscount);
  const nextTotals = {
    ...order.totals,
    memberDiscount,
    total
  };

  await fsMod.updateDoc(ref, {
    isMember: Boolean(isMember),
    totals: nextTotals,
    updatedAt
  });
  return { ...order, isMember: Boolean(isMember), totals: nextTotals, updatedAt };
}
