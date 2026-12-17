import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ProgressCopies } from './progress.mjs';

const id = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const work = (count, value = 'x') => Object.fromEntries(Array.from({ length: count }, (_, n) => [`oet-${n}`, value]));
test('saved work is copied daily per profile and survives a sudden loss', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oet-progress-'));
  const copies = new ProgressCopies(root);
  copies.save(id, work(10, 'first'), new Date('2026-12-01T08:00:00Z'));
  copies.save(id, work(12, 'second'), new Date('2026-12-01T20:00:00Z'));
  assert.equal(copies.status(id).copies, 1);
  assert.equal(copies.recover(id)['oet-11'], 'second');
  copies.save(id, work(2, 'after loss'), new Date('2026-12-01T21:00:00Z'));
  assert.equal(copies.status(id).copies, 2);
  // The near-empty copy made after the loss must not stand in for the work that was lost.
  assert.equal(copies.recover(id)['oet-11'], 'second');
  const all = copies.recover(id, true);
  assert.equal(all['oet-11'], 'second'); assert.equal(all['oet-0'], 'after loss');
  copies.save(id, {}, new Date('2026-12-02T08:00:00Z'));
  assert.equal(copies.status(id).copies, 2);
  for (let day = 1; day <= 40; day++) copies.save(id, work(3), new Date(Date.UTC(2027, 0, day)));
  assert.ok(copies.status(id).copies <= 31);
  assert.equal(copies.recover(id, true)['oet-11'], 'second');
  assert.deepEqual(copies.recover(other, true), {});
  assert.throws(() => copies.save('../x', work(1)), /profile/);
  assert.throws(() => copies.save(id, { a: 1 }), /Invalid/);
  fs.writeFileSync(path.join(root, 'progress-copies', id, '2027-03-01.json'), '{broken');
  assert.equal(copies.recover(id)['oet-0'], 'x');
  fs.rmSync(root, { recursive: true, force: true });
});
