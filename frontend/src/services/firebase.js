import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDoc } from 'firebase/firestore';

const env = import.meta.env;
if (!env.VITE_FIREBASE_API_KEY) throw new Error('Firebase is not configured. Copy frontend/.env.example to .env, fill it in and restart npm run dev.');
const app = initializeApp({ apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID, storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID, measurementId: env.VITE_FIREBASE_MEASUREMENT_ID });
// Analytics is skipped in browsers that do not support it.
isSupported().then(ok => { if (ok) getAnalytics(app); }).catch(() => {});
export const auth = getAuth(app);
export const db = getFirestore(app);
export const uid = () => auth.currentUser?.uid;

export async function getProfile() {
  const snap = await getDoc(doc(db, 'users', uid()));
  if (!snap.exists()) throw new Error('Your account profile is missing. Contact support.');
  if (snap.data().disabled) throw new Error('This account has been disabled by the admin.');
  return { id: snap.id, ...snap.data() };
}
