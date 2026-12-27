import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
export async function submitContact({ name, email, subject, message }) {
  const saved = await addDoc(collection(db, 'contactMessages'), { name, email, subject, message, createdAt: serverTimestamp() });
  const sent = await fetch('https://formsubmit.co/ajax/djayavahini@gmail.com', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ name, email, _subject: `QueueSense: ${subject}`, message }) }).then(r => r.json()).catch(() => null);
  if (String(sent?.success) !== 'true') throw new Error('Your message was saved, but the email could not be sent.');
  return { success: true, id: saved.id };
}
