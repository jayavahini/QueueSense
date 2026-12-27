import { collection } from 'firebase/firestore';
import { db } from './firebase';
import { rows, one, readLine, ordered, estimate, accuracyOf, hourRows, total, average } from './data';
import { crowdLevel } from '../utils/prediction';

const HOURS = [9, 10, 11, 12, 13, 14, 15, 16];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = date => new Date(`${date}T12:00:00Z`).getUTCDay();

function distanceKm(aLat, aLng, bLat, bLng) {
  const rad = v => v * Math.PI / 180;
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

async function view(place, distance = null) {
  const queue = await one('queues', place.id);
  if (!queue) return { ...place, distanceKm: distance, queueId: null, queue: 0, serving: 0, crowd: 'Low', waitMin: 0, waitMax: 0, confidence: 0, accuracy: null, patients: 0 };
  const line = await readLine(queue.id);
  const waiting = ordered(line).length;
  const wait = await estimate(queue, line, waiting);
  return { ...place, distanceKm: distance, queueId: queue.id, queueStatus: queue.status, queue: waiting, serving: queue.currentServing, crowd: crowdLevel(waiting), waitMin: wait.min, waitMax: wait.max, confidence: wait.confidence, accuracy: accuracyOf(queue), patients: total(hourRows(queue, 7), 'visits') };
}

export async function getPlaces({ query = '', latitude = null, longitude = null, category = '' } = {}) {
  const term = query.trim().toLowerCase();
  const near = Number.isFinite(latitude) && Number.isFinite(longitude);
  const [allPlaces, ratings] = await Promise.all([rows(collection(db, 'places')), rows(collection(db, 'ratings'))]);
  const reviewStats = ratings.reduce((map, r) => { const x = map[r.placeId] || { total: 0, count: 0 }; x.total += Number(r.stars) || 0; x.count += 1; map[r.placeId] = x; return map; }, {});
  const list = allPlaces
    .filter(p => p.country === 'India' && (!category || p.type === category))
    .filter(p => !term || [p.name, p.type, p.area, p.city, p.state].some(v => v?.toLowerCase().includes(term)))
    .map(p => ({ place: p, distance: near ? distanceKm(latitude, longitude, p.lat, p.lng) : null }))
    .sort((a, b) => (near ? a.distance - b.distance : a.place.name.localeCompare(b.place.name)))
    .slice(0, 20);
  return Promise.all(list.map(async ({ place, distance }) => { const result = await view(place, distance); const stats = reviewStats[place.id] || { total: 0, count: 0 }; return { ...result, ratingAverage: stats.count ? Number((stats.total / stats.count).toFixed(1)) : null, ratingCount: stats.count }; }));
}
export const getNearbyPlaces = (latitude, longitude) => getPlaces({ latitude, longitude });
export async function getPlaceById(id) {
  const place = await one('places', id);
  if (!place) return null;
  const [result, ratings] = await Promise.all([view(place), rows(collection(db, 'ratings'))]);
  const reviews = ratings.filter(r => r.placeId === id);
  return { ...result, ratingAverage: reviews.length ? Number((reviews.reduce((sum, r) => sum + Number(r.stars || 0), 0) / reviews.length).toFixed(1)) : null, ratingCount: reviews.length };
}
export async function getBestVisitTimes(placeId) {
  const queue = await one('queues', placeId);
  const history = queue ? hourRows(queue, 28) : [];
  if (!history.length) return [];
  const grid = DAYS.map((_, d) => HOURS.map(h => total(history.filter(r => r.hour === h && weekday(r.date) === d), 'visits')));
  const peak = Math.max(1, ...grid.flat());
  return [1, 2, 3, 4, 5, 6, 0].map(d => ({ day: DAYS[d], hours: grid[d].map(v => Math.max(1, Math.ceil((v / peak) * 4))) }));
}
export async function getWeeklyStats(queueId) {
  const queue = await one('queues', queueId);
  const week = queue ? hourRows(queue, 7) : [];
  return { visits: total(week, 'visits'), averageWait: average(week), includesDemoData: Boolean(queue?.isDemo) };
}
