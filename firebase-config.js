/**
 * Firebase 專案設定（供 GitHub Pages 免費雲端架設使用）
 * 安全性由 firestore.rules 與 Firebase Authentication 控管。
 */

export const firebaseConfig = {
  apiKey: 'AIzaSyCPQpq9zHRGGuniC5fL7RPhoyeohJGGj1Y',
  authDomain: 'coffeeshop-246a7.firebaseapp.com',
  projectId: 'coffeeshop-246a7',
  storageBucket: 'coffeeshop-246a7.firebasestorage.app',
  messagingSenderId: '1064506050828',
  appId: '1:1064506050828:web:433fe063a9e68131bce129',
  measurementId: 'G-5VY50RC88X'
};

export function isFirebaseConfigured() {
  return (
    Boolean(firebaseConfig.apiKey) &&
    firebaseConfig.apiKey !== 'YOUR_API_KEY' &&
    Boolean(firebaseConfig.projectId) &&
    firebaseConfig.projectId !== 'YOUR_PROJECT_ID'
  );
}
