// Pure functions: no database, so they are unit-testable.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const median = list => {
  const s = [...list].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function estimateWait({ ahead, averageServiceMinutes, serviceHistory = [], reportPaces = [], someoneBeingServed = false, pendingPriority = 0 }) {
  let service = averageServiceMinutes;
  const n = serviceHistory.length;
  if (n >= 5) { const w = clamp(n / 30, 0, 0.85); service = w * median(serviceHistory) + (1 - w) * service; }
  const reports = reportPaces.length;
  if (reports >= 3) service = 0.75 * service + 0.25 * median(reportPaces);

  // Half a service remains for whoever is at the counter; a pending priority request has a 50% chance of moving ahead.
  const units = ahead + (someoneBeingServed ? 0.5 : 0) + (ahead > 0 ? pendingPriority * 0.5 : 0);
  const minutes = Math.round(units * service);
  const spread = clamp(0.35 - n * 0.004 - reports * 0.01, 0.15, 0.35);
  const confidence = Math.round(clamp(55 + Math.min(n, 30) + Math.min(reports, 10) - pendingPriority * 3 - Math.max(0, ahead - 10) * 0.5, 30, 95));
  return {
    minutes, min: Math.floor(minutes * (1 - spread)), max: Math.ceil(minutes * (1 + spread)),
    confidence, confidenceLevel: confidence >= 80 ? 'High' : confidence >= 65 ? 'Medium' : 'Low',
    basis: n >= 5 ? 'recent service history' : 'configured average service time', isEstimate: true,
  };
}

// 100 = perfect. Returns null until there are enough finished visits to judge.
export function accuracyScore(pairs) {
  if (pairs.length < 5) return null;
  const total = pairs.reduce((sum, { predicted, actual }) => sum + Math.max(0, 1 - Math.abs(predicted - actual) / Math.max(predicted, actual, 5)), 0);
  return Math.round(100 * total / pairs.length);
}

const IST = 330 * 60000;
export const istParts = date => { const d = new Date(new Date(date).getTime() + IST); return { day: d.getUTCDay(), hour: d.getUTCHours() }; };
export const istStartOfDay = (now = Date.now()) => new Date(Math.floor((now + IST) / 86400000) * 86400000 - IST);
export const canTransition = (from, to) => ({ Waiting: ['Called', 'Completed', 'Skipped', 'Left'], Called: ['Completed', 'Skipped', 'Left'] }[from] || []).includes(to);
export const crowdLevel = waiting => (waiting < 8 ? 'Low' : waiting < 20 ? 'Moderate' : 'Busy');
export const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
