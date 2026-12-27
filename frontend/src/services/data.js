// Shared Firestore reads. Each place has one queue, and the queue id equals the place id.
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { estimateWait, accuracyScore, istStartOfDay } from '../utils/prediction';

export const rows = async ref => (await getDocs(ref)).docs.map(d => ({ id: d.id, ...d.data() }));
export const one = async (...path) => { const snap = await getDoc(doc(db, ...path)); return snap.exists() ? { id: snap.id, ...snap.data() } : null; };
export const readLine = queueId => rows(collection(db, 'queues', queueId, 'line'));
export const ordered = line => line.filter(l => l.state === 'Waiting').sort((a, b) => Number(b.priority) - Number(a.priority) || a.tokenSeq - b.tokenSeq);

export async function estimate(queue, line, ahead) {
  const reports = await rows(collection(db, 'queues', queue.id, 'reports'));
  const recent = Date.now() - 2 * 3600000;
  return estimateWait({
    ahead, averageServiceMinutes: queue.averageServiceMinutes, serviceHistory: queue.serviceSamples || [],
    reportPaces: reports.filter(r => r.pace && r.at.toMillis() > recent).map(r => r.pace),
    someoneBeingServed: line.some(l => l.state === 'Called'), pendingPriority: line.filter(l => l.pending && l.state === 'Waiting').length,
  });
}
export const accuracyOf = queue => accuracyScore(queue.accuracySamples || []);

// IST calendar days, newest first, as keys of queue.stats.
export const dayKeys = count => Array.from({ length: count }, (_, i) => new Date(istStartOfDay().getTime() - i * 86400000 + 330 * 60000).toISOString().slice(0, 10));
export const hourRows = (queue, days) => dayKeys(days).flatMap(date => Object.entries(queue.stats?.[date] || {}).map(([hour, v]) => ({ date, hour: Number(hour), ...v })));
export const total = (list, key) => list.reduce((sum, row) => sum + (row[key] || 0), 0);
export const average = list => (total(list, 'visits') ? Math.round(total(list, 'waitSum') / total(list, 'visits')) : null);
