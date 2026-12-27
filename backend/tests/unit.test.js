import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateWait, accuracyScore, canTransition, istParts, istStartOfDay, escapeRegex, crowdLevel, median } from '../../frontend/src/utils/prediction.js';

test('nobody ahead means no wait', () => assert.equal(estimateWait({ ahead: 0, averageServiceMinutes: 5 }).minutes, 0));
test('uses configured average without history', () => {
  const e = estimateWait({ ahead: 4, averageServiceMinutes: 5, someoneBeingServed: true });
  assert.equal(e.minutes, 23); assert.ok(e.min < 23 && e.max > 23); assert.equal(e.confidenceLevel, 'Low');
});
test('history shifts estimate and raises confidence', () => {
  const base = estimateWait({ ahead: 5, averageServiceMinutes: 5 });
  const learned = estimateWait({ ahead: 5, averageServiceMinutes: 5, serviceHistory: Array(30).fill(10) });
  assert.ok(learned.minutes > base.minutes && learned.confidence > base.confidence);
});
test('pending priority requests add time', () => assert.equal(estimateWait({ ahead: 3, averageServiceMinutes: 10, pendingPriority: 2 }).minutes, 40));
test('two reports are ignored, three are used', () => {
  assert.equal(estimateWait({ ahead: 4, averageServiceMinutes: 4, reportPaces: [20, 20] }).minutes, 16);
  assert.equal(estimateWait({ ahead: 4, averageServiceMinutes: 4, reportPaces: [20, 20, 20] }).minutes, 32);
});
test('accuracy needs five samples', () => {
  assert.equal(accuracyScore([{ predicted: 10, actual: 10 }]), null);
  assert.equal(accuracyScore(Array(5).fill({ predicted: 10, actual: 10 })), 100);
  assert.equal(accuracyScore(Array(5).fill({ predicted: 10, actual: 20 })), 50);
});
test('status transitions', () => {
  assert.ok(canTransition('Waiting', 'Called')); assert.ok(canTransition('Called', 'Completed'));
  assert.ok(!canTransition('Completed', 'Called')); assert.ok(!canTransition('Left', 'Completed'));
});
test('India time buckets', () => {
  assert.deepEqual(istParts('2026-12-23T03:45:00Z'), { day: 3, hour: 9 });
  assert.equal(istStartOfDay(Date.parse('2026-12-23T20:00:00Z')).toISOString(), '2026-12-23T18:30:00.000Z');
});
test('helpers', () => {
  assert.equal(median([3, 1, 2, 4]), 2.5);
  assert.equal(crowdLevel(20), 'Busy');
  assert.ok(new RegExp(escapeRegex('a(b')).test('a(b'));
});
