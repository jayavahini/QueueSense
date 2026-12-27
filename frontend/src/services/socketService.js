// Live updates through Firestore listeners (keeps the function name the dashboards already use).
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db, uid, getProfile } from './firebase';

export function subscribeQueueUpdates(queueIds, onChange) {
  let timer, stopped = false;
  const stops = [];
  const changed = () => { clearTimeout(timer); timer = setTimeout(onChange, 300); };
  const listen = (label, ref) => stops.push(onSnapshot(ref, changed, error => console.error(`QueueSense live listener [${label}] failed:`, error.code, error.message)));
  getProfile().then(({ role }) => {
    if (stopped) return;
    queueIds.forEach(id => { listen(`queue:${id}`, doc(db, 'queues', id)); listen(`line:${id}`, collection(db, 'queues', id, 'line')); });
    if (role === 'Staff') queueIds.forEach(id => listen(`staff-entries:${id}`, query(collection(db, 'entries'), where('queueId', '==', id))));
    else listen('visitor-entries', query(collection(db, 'entries'), where('visitorId', '==', uid())));
  }).catch(() => {});
  return () => { stopped = true; clearTimeout(timer); stops.forEach(stop => stop()); };
}
