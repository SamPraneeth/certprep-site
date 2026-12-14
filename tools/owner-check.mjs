#!/usr/bin/env node
// Marks questions as checked (or not) by the site owner. The record is content/owner-checks.json;
// restart the API afterwards and it copies the list into MySQL. Every question not listed shows
// on the site as "Not owner-checked".
//
//   node tools/owner-check.mjs mark <question-id> [<question-id> ...] [--on YYYY-MM-DD]
//   node tools/owner-check.mjs unmark <question-id> [<question-id> ...]
//   node tools/owner-check.mjs list
//
// Question ids are the "id" values in content/questions/*.json (for example ccaof-medium-01).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHOWN = new Set(['checked', 'reviewed']); // the statuses the API loads

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function shownIds(contentDir) {
  const ids = new Set();
  for (const name of readdirSync(join(contentDir, 'questions')).filter(n => n.endsWith('.json'))) {
    for (const q of readJson(join(contentDir, 'questions', name)).questions ?? []) {
      if (SHOWN.has(q.status)) ids.add(q.id);
    }
  }
  return ids;
}

function load(contentDir) {
  const path = join(contentDir, 'owner-checks.json');
  const file = readJson(path);
  file.checked ??= [];
  return { path, file };
}

function save({ path, file }) {
  file.checked.sort((a, b) => a.id.localeCompare(b.id));
  writeFileSync(path, JSON.stringify(file, null, 2) + '\n');
}

export function listChecked(contentDir) {
  return load(contentDir).file.checked;
}

export function mark(contentDir, ids, on = new Date().toISOString().slice(0, 10)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on))) {
    throw new Error(`The date must be YYYY-MM-DD, not "${on}".`);
  }
  const shown = shownIds(contentDir);
  const unknown = ids.filter(id => !shown.has(id));
  if (unknown.length) {
    throw new Error(`Not a question shown on the site: ${unknown.join(', ')}. Nothing was changed.`);
  }
  const record = load(contentDir);
  record.file.checked = record.file.checked.filter(c => !ids.includes(c.id)).concat(ids.map(id => ({ id, on })));
  save(record);
}

export function unmark(contentDir, ids) {
  const record = load(contentDir);
  record.file.checked = record.file.checked.filter(c => !ids.includes(c.id));
  save(record);
}

function main(argv) {
  const contentDir = resolve(process.env.CERTPREP_CONTENT_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'content'));
  const [command, ...rest] = argv;
  const onAt = rest.indexOf('--on');
  const on = onAt >= 0 ? rest[onAt + 1] : undefined;
  const ids = rest.filter((_, i) => onAt < 0 || (i !== onAt && i !== onAt + 1));
  if (command === 'list') {
    const checked = listChecked(contentDir);
    console.log(checked.length ? checked.map(c => `${c.id}  checked ${c.on}`).join('\n') : 'No questions are owner-checked yet.');
  } else if ((command === 'mark' || command === 'unmark') && ids.length) {
    command === 'mark' ? mark(contentDir, ids, on) : unmark(contentDir, ids);
    console.log(`${command === 'mark' ? 'Marked' : 'Unmarked'} ${ids.length} question(s). Restart the API to show the change.`);
  } else {
    console.log('Usage: node tools/owner-check.mjs mark <question-id>... [--on YYYY-MM-DD] | unmark <question-id>... | list');
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
