import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, deleteUser, onAuthStateChanged } from 'firebase/auth';
import { writeBatch, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, uid, getProfile } from './firebase';

const messages = {
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/weak-password': 'Please choose a stronger password.',
  'auth/too-many-requests': 'Too many attempts. Please try again later.',
  'auth/network-request-failed': 'Cannot reach Firebase. Check your internet connection.',
};
const friendly = error => new Error(messages[error.code] || error.message);

onAuthStateChanged(auth, user => { if (!user) window.dispatchEvent(new Event('queuesense:expired')); });

export async function login({ email, password }) {
  try { await signInWithEmailAndPassword(auth, email.includes('@') ? email.trim() : `${email.trim().toLowerCase()}@queuesense.admin`, password); return await getProfile(); }
  catch (error) { throw friendly(error); }
}
export async function register({ name, email, phone, password, role, requestedPlaceId }) {
  try {
    const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const profile = { name: name.trim(), email: user.email, phone: phone.trim(), role, assignedPlaces: [], ...(role === 'Staff' ? { requestedPlaceId: requestedPlaceId || '', assignmentStatus: requestedPlaceId ? 'Pending' : 'Unassigned' } : {}) };
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', user.uid), { ...profile, createdAt: serverTimestamp() });
      await batch.commit();
    }
    catch (error) { await deleteUser(user); throw error; }
    return { id: user.uid, ...profile };
  } catch (error) { throw friendly(error); }
}
export async function restoreSession() {
  await auth.authStateReady();
  return auth.currentUser ? getProfile() : null;
}
export const logout = () => signOut(auth);
export async function requestPasswordReset(email) {
  try { await sendPasswordResetEmail(auth, email.trim()); } catch (error) { throw friendly(error); }
  return { message: 'If an account exists, password reset instructions will be sent.' };
}
export async function updateProfile({ name, phone }) {
  await updateDoc(doc(db, 'users', uid()), { name: name.trim(), phone: phone.trim() });
  return getProfile();
}

