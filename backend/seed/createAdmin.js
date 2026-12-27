// Usage: npm run create-admin -- "<password>"   (login username: admin)
import { auth, db } from './admin.js';
const password = process.argv[2];
if (!password || password.length < 6) { console.error('Give a password of at least 6 characters.'); process.exit(1); }
const email = 'admin@queuesense.admin';
const found = await auth.getUserByEmail(email).catch(() => null);
const user = found ? await auth.updateUser(found.uid, { password }) : await auth.createUser({ email, password });
await db.doc(`users/${user.uid}`).set({ name: 'Admin', email, phone: '', role: 'Admin', assignedPlaces: [] });
console.log('Admin ready. Log in with username: admin');
