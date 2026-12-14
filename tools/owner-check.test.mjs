// Run with: node --test tools/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mark, unmark, listChecked } from './owner-check.mjs';

function content() {
  const dir = mkdtempSync(join(tmpdir(), 'owner-check-'));
  mkdirSync(join(dir, 'questions'));
  writeFileSync(join(dir, 'questions', 'ccao-f.json'), JSON.stringify({ questions: [
    { id: 'q-shown', status: 'checked' }, { id: 'q-reviewed', status: 'reviewed' }, { id: 'q-draft', status: 'draft' },
  ] }));
  writeFileSync(join(dir, 'owner-checks.json'), JSON.stringify({ note: 'keep me', checked: [] }));
  return dir;
}
const file = dir => JSON.parse(readFileSync(join(dir, 'owner-checks.json'), 'utf8'));

test('marks a shown question as owner-checked on the given day and keeps the note', () => {
  const dir = content();
  mark(dir, ['q-shown'], '2026-12-20');
  assert.deepEqual(file(dir), { note: 'keep me', checked: [{ id: 'q-shown', on: '2026-12-20' }] });
});

test('marking again keeps one entry, and entries stay sorted by id', () => {
  const dir = content();
  mark(dir, ['q-shown'], '2026-12-20');
  mark(dir, ['q-shown', 'q-reviewed'], '2026-12-21');
  assert.deepEqual(file(dir).checked, [{ id: 'q-reviewed', on: '2026-12-21' }, { id: 'q-shown', on: '2026-12-21' }]);
});

test('unmark takes a question off the list', () => {
  const dir = content();
  mark(dir, ['q-shown', 'q-reviewed'], '2026-12-20');
  unmark(dir, ['q-shown']);
  assert.deepEqual(listChecked(dir), [{ id: 'q-reviewed', on: '2026-12-20' }]);
});

test('refuses a question id that is not shown on the site, and changes nothing', () => {
  const dir = content();
  assert.throws(() => mark(dir, ['q-shown', 'no-such-question'], '2026-12-20'), /no-such-question/);
  assert.throws(() => mark(dir, ['q-draft'], '2026-12-20'), /q-draft/);
  assert.deepEqual(file(dir).checked, []);
});

test('refuses a date that is not YYYY-MM-DD', () => {
  const dir = content();
  assert.throws(() => mark(dir, ['q-shown'], '20/12/2026'), /YYYY-MM-DD/);
});
