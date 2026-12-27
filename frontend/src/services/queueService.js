import { collection, deleteDoc, doc, query, runTransaction, serverTimestamp, setDoc, Timestamp, where, writeBatch } from 'firebase/firestore';
import { db, uid, getProfile } from './firebase';
import { rows, one, readLine, ordered, estimate, accuracyOf, hourRows, total, average, dayKeys } from './data';
import { canTransition, istParts } from '../utils/prediction';

const entryRef = id => doc(db, 'entries', id);
const queueRef = id => doc(db, 'queues', id);
const lineRef = (queueId, id) => doc(db, 'queues', queueId, 'line', id);
// One lock per visitor prevents joining multiple places at the same time.
const lockRef = user => doc(db, 'locks', user);
const ms = stamp => stamp?.toMillis?.() ?? Date.now();
const clock = value => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const mine = () => rows(query(collection(db, 'entries'), where('visitorId', '==', uid())));
const ofQueue = queueId => rows(query(collection(db, 'entries'), where('queueId', '==', queueId)));
const newestFirst = list => list.sort((a, b) => ms(b.entryTime) - ms(a.entryTime));

/* Visitor */
export async function joinQueue(queueId) {
  const [profile, queueNow, line, place, activeEntries] = await Promise.all([getProfile(), one('queues', queueId), readLine(queueId), one('places', queueId), mine()]);
  if (activeEntries.some(e => ['Waiting', 'Called'].includes(e.status))) throw new Error('You already have an active queue entry. Leave or complete it before joining another place.');
  const ahead = ordered(line).length;
  const wait = await estimate(queueNow, line, ahead);
  const ref = doc(collection(db, 'entries'));
  await runTransaction(db, async tx => {
    const lock = await tx.get(lockRef(uid()));
    if (lock.exists()) throw new Error('You are already in this queue.');
    const queue = (await tx.get(queueRef(queueId))).data();
    if (queue.status !== 'Open' || place.operatingStatus !== 'Open') throw new Error('This queue is not accepting visitors right now.');
    const tokenSeq = queue.lastToken + 1;
    tx.update(queueRef(queueId), { lastToken: tokenSeq });
    tx.set(ref, { visitorId: uid(), visitorName: profile.name, queueId, placeName: place.name, tokenSeq, token: `A-${String(tokenSeq).padStart(3, '0')}`, status: 'Waiting', priority: false, priorityReason: '', priorityRequest: null, entryTime: serverTimestamp(), joinAhead: ahead, estimatedAtJoin: wait.minutes, calledAt: null, closedAt: null });
    tx.set(lineRef(queueId, ref.id), { tokenSeq, priority: false, pending: false, state: 'Waiting' });
    tx.set(lockRef(uid()), { entryId: ref.id, visitorId: uid(), queueId });
  });
  return { id: ref.id };
}

async function entryView(entry) {
  const [queue, line] = await Promise.all([one('queues', entry.queueId), readLine(entry.queueId)]);
  const ahead = Math.max(0, ordered(line).findIndex(l => l.id === entry.id));
  return {
    id: entry.id, queueId: entry.queueId, placeId: entry.queueId, placeName: entry.placeName, token: entry.token, status: entry.status,
    peopleAhead: entry.status === 'Waiting' ? ahead : 0, wait: entry.status === 'Waiting' ? await estimate(queue, line, ahead) : null,
    priority: entry.priority, reason: entry.priorityReason, priorityRequest: entry.priorityRequest,
  };
}
export async function getActiveEntries() {
  return Promise.all(newestFirst((await mine()).filter(e => ['Waiting', 'Called'].includes(e.status))).map(entryView));
}
export async function getHistory() {
  const [entries, ratings] = await Promise.all([mine(), rows(collection(db, 'ratings'))]);
  const rated = new Set(ratings.map(r => r.entryId));
  return newestFirst(entries).slice(0, 50).map(e => ({ id: e.id, queueId: e.queueId, placeName: e.placeName, token: e.token, status: e.status, entryTime: ms(e.entryTime), rated: rated.has(e.id), staffName: e.completedByName || '', staffId: e.completedBy || '' }));
}
export async function submitVisitRating(entryId, stars, feedback = '') {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new Error('Choose a rating from 1 to 5 stars.');
  const ref = doc(db, 'ratings', entryId);
  await runTransaction(db, async tx => {
    const [entrySnap, existing] = await Promise.all([tx.get(entryRef(entryId)), tx.get(ref)]);
    const entry = entrySnap.data();
    if (!entry || entry.visitorId !== uid() || entry.status !== 'Completed') throw new Error('Only your completed visits can be rated.');
    if (existing.exists()) throw new Error('You have already rated this visit.');
    if (!entry.completedBy) throw new Error('This visit has no recorded staff member, so it cannot be rated for staff service.');
    tx.set(ref, { entryId, placeId: entry.queueId, placeName: entry.placeName, staffId: entry.completedBy, staffName: entry.completedByName || 'QueueSense staff', stars, createdAt: serverTimestamp() });
    tx.set(doc(db, 'ratingFeedback', entryId), { entryId, visitorId: uid(), placeId: entry.queueId, staffId: entry.completedBy, staffName: entry.completedByName || 'QueueSense staff', feedback: feedback.trim().slice(0, 500), createdAt: serverTimestamp() });
  });
}

export async function leaveQueue(entryId) {
  const entry = await one('entries', entryId);
  const batch = writeBatch(db);
  batch.update(entryRef(entryId), { status: 'Left', closedAt: serverTimestamp() });
  batch.delete(lineRef(entry.queueId, entryId));
  if (await one('locks', uid())) batch.delete(lockRef(uid()));
  await batch.commit();
  await deleteDoc(doc(db, 'queues', entry.queueId, 'reports', uid())).catch(() => {});
}
export async function requestPriority(entryId, priorityType, reason) {
  const entry = await one('entries', entryId);
  if (entry.priorityRequest) throw new Error('A priority request already exists for this visit.');
  const batch = writeBatch(db);
  batch.update(entryRef(entryId), { priorityRequest: { type: priorityType, reason: reason.trim().slice(0, 200), status: 'Pending', response: '' } });
  batch.update(lineRef(entry.queueId, entryId), { pending: true });
  await batch.commit();
}
export async function reportPosition(queueId, position, time) {
  const entry = (await mine()).find(e => e.queueId === queueId && ['Waiting', 'Called'].includes(e.status));
  if (!entry) throw new Error('Join this queue before reporting your position.');
  const [hours, minutes] = time.split(':').map(Number);
  const observed = new Date();
  observed.setHours(hours, minutes, 0, 0);
  if (observed - Date.now() > 12 * 3600000) observed.setDate(observed.getDate() - 1);
  if (observed < ms(entry.entryTime) - 60000 || observed > Date.now() + 5 * 60000) throw new Error('Time must be between when you joined and now.');
  const moved = entry.joinAhead - Number(position);
  const pace = moved > 0 ? Math.min(60, Math.max(1, (observed - ms(entry.entryTime)) / 60000 / moved)) : 0;
  await setDoc(doc(db, 'queues', queueId, 'reports', uid()), { position: Number(position), pace, at: Timestamp.now() });
}

/* Staff */
export async function getStaffQueues() {
  const { assignedPlaces = [] } = await getProfile();
  const list = await Promise.all(assignedPlaces.map(async id => ({ queue: await one('queues', id), place: await one('places', id) })));
  return list.filter(x => x.queue && x.place).map(({ queue, place }) => ({ id: queue.id, name: queue.name, placeName: place.name }));
}
export async function getQueue(queueId) {
  const today = dayKeys(1)[0];
  const isToday = e => new Date(ms(e.closedAt) + 330 * 60000).toISOString().slice(0, 10) === today;
  return (await ofQueue(queueId))
    .filter(e => ['Waiting', 'Called'].includes(e.status) || (e.status !== 'Left' && isToday(e)))
    .sort((a, b) => a.tokenSeq - b.tokenSeq)
    .map(e => ({ id: e.id, token: e.token, name: e.visitorName, status: e.status === 'Completed' ? 'Done' : e.status, priority: e.priority, reason: e.priorityReason, time: clock(ms(e.entryTime)) }));
}

const audit = (tx, queueId, entryId, action) => tx.set(doc(collection(db, 'audit')), { staffId: uid(), queueId, entryId, action, at: serverTimestamp() });

// Returns the updated entry, or null if someone else changed it first.
async function move(entryId, status, onlyFrom) {
  const actorProfile = status === 'Completed' ? await getProfile() : null;
  return runTransaction(db, async tx => {
    const snap = await tx.get(entryRef(entryId));
    const entry = snap.data();
    if (onlyFrom && entry.status !== onlyFrom) return null;
    if (!canTransition(entry.status, status)) throw new Error(`A ${entry.status.toLowerCase()} visitor cannot be marked ${status.toLowerCase()}.`);
    const queue = (await tx.get(queueRef(entry.queueId))).data();
    const visitorLock = status === 'Called' ? null : await tx.get(lockRef(entry.visitorId));
    const now = Timestamp.now();
    const change = { updatedAt: serverTimestamp() };
    if (status === 'Called') {
      tx.update(entryRef(entryId), { status, calledAt: now });
      tx.update(lineRef(entry.queueId, entryId), { state: 'Called', pending: false });
      change.currentServing = entry.tokenSeq;
    } else {
      const pending = entry.priorityRequest?.status === 'Pending';
      tx.update(entryRef(entryId), { status, closedAt: now, ...(status === 'Completed' ? { completedBy: uid(), completedByName: actorProfile.name } : {}), ...(pending && { 'priorityRequest.status': 'Rejected', 'priorityRequest.response': 'Visit closed before review' }) });
      tx.delete(lineRef(entry.queueId, entryId));
      if (visitorLock?.exists()) tx.delete(lockRef(entry.visitorId));
    }
    if (status === 'Completed') {
      const calledAt = entry.calledAt ? ms(entry.calledAt) : ms(now);
      const waited = Math.max(0, (calledAt - ms(entry.entryTime)) / 60000);
      const service = (ms(now) - calledAt) / 60000;
      const { hour } = istParts(ms(entry.entryTime));
      const date = new Date(ms(entry.entryTime) + 330 * 60000).toISOString().slice(0, 10);
      const stats = { ...queue.stats };
      const day = { ...stats[date] };
      const slot = day[hour] || { visits: 0, waitSum: 0, estSum: 0 };
      day[hour] = { visits: slot.visits + 1, waitSum: slot.waitSum + waited, estSum: slot.estSum + entry.estimatedAtJoin };
      stats[date] = day;
      change.stats = Object.fromEntries(Object.entries(stats).sort().slice(-35));
      if (service >= 1 && service <= 120) change.serviceSamples = [...(queue.serviceSamples || []), service].slice(-50);
      if (!entry.priority) change.accuracySamples = [...(queue.accuracySamples || []), { predicted: entry.estimatedAtJoin, actual: waited }].slice(-100);
    }
    tx.update(queueRef(entry.queueId), change);
    audit(tx, entry.queueId, entryId, status);
    return { ...entry, id: entryId, status };
  });
}
export async function callNextVisitor(queueId) {
  for (const next of ordered(await readLine(queueId))) {
    const entry = await move(next.id, 'Called', 'Waiting');
    if (entry) return { token: entry.token, name: entry.visitorName };
  }
  throw new Error('There are no waiting visitors.');
}
export const updateQueueItem = (entryId, status) => move(entryId, status === 'Done' ? 'Completed' : status);

export async function getMyStaffRatings() {
  const ratings = await rows(query(collection(db, 'ratings'), where('staffId', '==', uid())));
  const count = ratings.length;
  return { count, average: count ? Number((ratings.reduce((sum, r) => sum + Number(r.stars || 0), 0) / count).toFixed(1)) : null, ratings: newestFirst(ratings).slice(0, 20) };
}

export async function getPriorityLog(queueId) {
  return newestFirst((await ofQueue(queueId)).filter(e => e.priorityRequest)).slice(0, 50)
    .map(({ id, visitorName, priorityRequest: r, entryTime }) => ({ id, name: visitorName, reason: r.reason ? `${r.type}: ${r.reason}` : r.type, status: r.status, time: clock(ms(entryTime)) }));
}
export async function decidePriority(entryId, decision) {
  await runTransaction(db, async tx => {
    const entry = (await tx.get(entryRef(entryId))).data();
    if (entry.priorityRequest?.status !== 'Pending') throw new Error('This request was already decided.');
    const approved = decision === 'Approved';
    tx.update(entryRef(entryId), { 'priorityRequest.status': decision, ...(approved && { priority: true, priorityReason: entry.priorityRequest.type }) });
    if (entry.status === 'Waiting') tx.update(lineRef(entry.queueId, entryId), { priority: approved, pending: false });
    tx.update(queueRef(entry.queueId), { updatedAt: serverTimestamp() });
    audit(tx, entry.queueId, entryId, `PRIORITY_${decision.toUpperCase()}`);
  });
}
export async function getAnalytics(queueId, range) {
  const queue = await one('queues', queueId);
  const list = hourRows(queue, range === 'week' ? 7 : 1);
  const hours = [9, 10, 11, 12, 13, 14, 15, 16].map(h => ({ hour: `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`, rows: list.filter(r => r.hour === h) }));
  return {
    waitTrend: hours.map(({ hour, rows: r }) => ({ hour, actual: average(r), predicted: total(r, 'visits') ? Math.round(total(r, 'estSum') / total(r, 'visits')) : null })),
    peakHours: hours.map(({ hour, rows: r }) => ({ hour, visits: total(r, 'visits') })),
    averageWait: average(list), accuracy: accuracyOf(queue),
  };
}
