// Tests for osv-gate.mjs, the step that fails CI on high or critical Java findings.
// The fixture is real OSV-Scanner JSON output for old, known-vulnerable packages
// (log4j-core 2.14.1, snakeyaml 1.33), trimmed to three findings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blockingFindings, allFindings, formatReport } from './osv-gate.mjs';

const sample = JSON.parse(readFileSync(new URL('./fixtures/osv-sample.json', import.meta.url), 'utf8'));
const empty = { results: [] };

test('a scan with no results has no findings', () => {
  assert.deepEqual(allFindings(empty), []);
  assert.deepEqual(blockingFindings(empty), []);
});

test('critical and high findings block, moderate ones do not', () => {
  const ids = blockingFindings(sample).map((f) => f.id).sort();
  assert.deepEqual(ids, ['GHSA-jfh8-c2jp-5v3q', 'GHSA-mjmj-j48q-9wg2']);
});

test('each finding names the package, version, CVE, level, score and fix versions', () => {
  const log4shell = allFindings(sample).find((f) => f.id === 'GHSA-jfh8-c2jp-5v3q');
  assert.equal(log4shell.package, 'org.apache.logging.log4j:log4j-core');
  assert.equal(log4shell.version, '2.14.1');
  assert.deepEqual(log4shell.cves, ['CVE-2021-44228']);
  assert.equal(log4shell.level, 'CRITICAL');
  assert.equal(log4shell.score, 10);
  assert.ok(log4shell.fixedIn.includes('2.15.0'));
});

test('fix versions come only from the scanned package, not other packages in the same advisory', () => {
  const log4shell = allFindings(sample).find((f) => f.id === 'GHSA-jfh8-c2jp-5v3q');
  // 1.9.2 is a fix version for org.ops4j.pax.logging:pax-logging-log4j2, listed in the same advisory.
  assert.ok(!log4shell.fixedIn.includes('1.9.2'));
});

test('a HIGH advisory label blocks even when the CVSS score is missing', () => {
  const noScore = structuredClone(sample);
  for (const p of noScore.results[0].packages) for (const g of p.groups) g.max_severity = '';
  const ids = blockingFindings(noScore).map((f) => f.id).sort();
  assert.deepEqual(ids, ['GHSA-jfh8-c2jp-5v3q', 'GHSA-mjmj-j48q-9wg2']);
});

test('a score of 7.0 or more blocks even when the advisory label says MODERATE', () => {
  const raised = structuredClone(sample);
  const log4j = raised.results[0].packages.find((p) => p.package.name.endsWith('log4j-core'));
  log4j.groups.find((g) => g.ids.includes('GHSA-3pxv-7cmr-fjr4')).max_severity = '7.5';
  assert.ok(blockingFindings(raised).some((f) => f.id === 'GHSA-3pxv-7cmr-fjr4'));
});

test('a finding with no score and no label is listed as UNKNOWN and does not block', () => {
  const unknown = structuredClone(sample);
  const log4j = unknown.results[0].packages.find((p) => p.package.name.endsWith('log4j-core'));
  log4j.groups.find((g) => g.ids.includes('GHSA-3pxv-7cmr-fjr4')).max_severity = '';
  log4j.vulnerabilities.find((v) => v.id === 'GHSA-3pxv-7cmr-fjr4').database_specific = {};
  const f = allFindings(unknown).find((x) => x.id === 'GHSA-3pxv-7cmr-fjr4');
  assert.equal(f.level, 'UNKNOWN');
  assert.ok(!blockingFindings(unknown).some((x) => x.id === 'GHSA-3pxv-7cmr-fjr4'));
});

test('the report counts findings by level and lists each blocking one', () => {
  const report = formatReport(sample);
  assert.match(report, /3 findings: 1 critical, 1 high, 1 moderate, 0 low, 0 unknown/);
  assert.match(report, /CRITICAL.*org\.apache\.logging\.log4j:log4j-core 2\.14\.1.*CVE-2021-44228/);
  assert.match(report, /HIGH.*org\.yaml:snakeyaml 1\.33.*CVE-2022-1471.*fixed in 2\.0/);
});

test('a malicious-package advisory (MAL-) blocks even with no score or label', () => {
  const mal = structuredClone(sample);
  const yaml = mal.results[0].packages.find((p) => p.package.name === 'org.yaml:snakeyaml');
  yaml.vulnerabilities.push({ id: 'MAL-2026-1', aliases: [], summary: 'Malicious code', affected: [] });
  yaml.groups.push({ ids: ['MAL-2026-1'], aliases: ['MAL-2026-1'], max_severity: '' });
  assert.ok(blockingFindings(mal).some((f) => f.id === 'MAL-2026-1'));
});

test('a vulnerability that is in no group is still counted', () => {
  const ungrouped = structuredClone(sample);
  const yaml = ungrouped.results[0].packages.find((p) => p.package.name === 'org.yaml:snakeyaml');
  yaml.groups = [];
  const f = allFindings(ungrouped).find((x) => x.id === 'GHSA-mjmj-j48q-9wg2');
  assert.equal(f?.level, 'HIGH');
});

test('output without a results list is refused rather than read as clean', () => {
  assert.throws(() => allFindings({}), /results/);
  assert.throws(() => allFindings({ results: null }), /results/);
});
