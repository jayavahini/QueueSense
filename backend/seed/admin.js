import { readFileSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

let key;
try { key = JSON.parse(readFileSync(new URL('../serviceAccountKey.json', import.meta.url))); }
catch { console.error('Put your service account key at backend/serviceAccountKey.json (see README step 4).'); process.exit(1); }
initializeApp({ credential: cert(key) });
export const auth = getAuth();
export const db = getFirestore();
