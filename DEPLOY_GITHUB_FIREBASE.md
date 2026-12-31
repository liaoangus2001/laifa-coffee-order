# 來發咖啡點餐系統｜免費架設指南（GitHub Pages ＋ Firebase）

本系統採用純靜態前端（GitHub Pages 免費託管）搭配 Google Firebase 免費方案（Spark Plan，免綁信用卡），讓顧客掃碼即可點餐、員工端即時收單響鈴，且全天候不休眠。

---

## 第一步：建立免費 Firebase 專案（約 3 分鐘）

1. 前往 [Firebase Console](https://console.firebase.google.com/)，使用 Google 帳號登入並點選 **「建立專案」**（例如命名為 `laifa-coffee-order`，Google Analytics 可關閉）。
2. 在專案首頁點選 **`</>`（網頁應用程式）**，輸入名稱（如 `laifa-web`）並註冊，複製畫面出現的 `firebaseConfig` 物件。
3. 將該物件貼入本專案的 `firebase-config.js` 取代範例值：

```js
export const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "你的專案ID.firebaseapp.com",
  projectId: "你的專案ID",
  storageBucket: "你的專案ID.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef"
};
```

---

## 第二步：開啟 Authentication（區分顧客與員工權限）

1. 在左側選單點選 **建置 → Authentication → 開始使用**。
2. 在 **Sign-in method（登入方式）** 分頁中開啟以下兩項：
   - **匿名（Anonymous）**：點選「啟用」→ 儲存（讓顧客免登入就能自動下單並即時追蹤自己的訂單進度）。
   - **電子郵件／密碼（Email/Password）**：點選「啟用」→ 儲存。
3. 切換到 **Users（使用者）** 分頁 → 點選 **「新增使用者」**：
   - 建立門市員工專用帳號（例如 `staff@laifa.coffee` 與自訂密碼）。
   - 網頁沒有開放註冊按鈕，因此只有您在此處建立的帳號能登入員工接單頁。

---

## 第三步：開啟 Cloud Firestore 並貼上安全規則

1. 在左側選單點選 **建置 → Firestore Database → 建立資料庫**。
   - 位置建議選擇 **`asia-east1 (台灣)`**（速度最快）。
   - 先以 **正式版模式** 建立即可。
2. 建立完成後，點選上方 **規則（Rules）** 分頁，將本專案內 [firestore.rules](./firestore.rules) 的全部內容貼入並點選 **「發佈」**。

> 此安全規則可確保：
> - 顧客只能送出新訂單、查看**自己的**訂單狀態，完全無法偷看全店訂單或更改狀態。
> - 只有您手動建立的員工帳號登入後，才能讀取全店訂單與更新出餐狀態。

---

## 第四步：推送到 GitHub 並開啟 GitHub Pages

當您填好 `firebase-config.js` 後，只要把專案推送到 GitHub 公開儲存庫，並在該儲存庫的 **Settings → Pages**：
- **Source**：選擇 `Deploy from a branch`
- **Branch**：選擇 `main`、資料夾選 `/ (root)` → 按 **Save**

約 1 分鐘後即可獲得永久免費的 HTTPS 網址：
- **顧客點餐頁（可做成桌上 QR Code）**：`https://<您的GitHub帳號>.github.io/<儲存庫名稱>/`
- **員工接單頁（僅門市平板開啟）**：`https://<您的GitHub帳號>.github.io/<儲存庫名稱>/staff.html`
