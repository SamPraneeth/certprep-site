// Reads OSV-Scanner JSON output and fails when any finding is high or critical.
//
// A finding counts as high or critical when either its CVSS score (OSV-Scanner's
// max_severity for the group) is 7.0 or more, or its advisory label
// (database_specific.severity) says HIGH or CRITICAL. The higher of the two wins.
// Findings with neither are listed as UNKNOWN and do not fail the build, except
// malicious-package advisories (ids starting MAL-), which always fail it.
//
// Usage: node osv-gate.mjs <osv-scanner-output.json>
// Exit codes: 0 = nothing high or critical, 1 = high or critical found, 2 = bad input.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RANK = { UNKNOWN: 0, LOW: 1, MODERATE: 2, HIGH: 3, CRITICAL: 4 };

function levelFromScore(score) {
  if (score === null) return 'UNKNOWN';
  if (score >= 9) return 'CRITICAL';
  if (score >= 7) return 'HIGH';
  if (score >= 4) return 'MODERATE';
  if (score > 0) return 'LOW';
  return 'UNKNOWN';
}

function levelFromLabel(label) {
  const upper = String(label ?? '').toUpperCase();
  if (upper === 'MEDIUM') return 'MODERATE';
  return upper in RANK ? upper : 'UNKNOWN';
}

function fixedVersions(vuln, packageName) {
  const fixed = [];
  for (const affected of vuln.affected ?? []) {
    if (affected.package?.name !== packageName) continue;
    for (const range of affected.ranges ?? []) {
      for (const event of range.events ?? []) {
        if (event.fixed && !fixed.includes(event.fixed)) fixed.push(event.fixed);
      }
    }
  }
  return fixed;
}

export function allFindings(osv) {
  if (!Array.isArray(osv?.results)) {
    throw new Error('OSV-Scanner output has no results list');
  }
  const findings = [];
  for (const result of osv.results) {
    for (const pkg of result.packages ?? []) {
      const vulns = new Map((pkg.vulnerabilities ?? []).map((v) => [v.id, v]));
      const groups = [...(pkg.groups ?? [])];
      // A vulnerability that is in no group becomes a group of its own.
      const grouped = new Set(groups.flatMap((g) => g.ids));
      for (const v of vulns.values()) {
        if (!grouped.has(v.id)) groups.push({ ids: [v.id], aliases: v.aliases ?? [], max_severity: '' });
      }
      for (const group of groups) {
        const parsed = Number.parseFloat(group.max_severity);
        const score = Number.isFinite(parsed) ? parsed : null;
        const members = group.ids.map((id) => vulns.get(id)).filter(Boolean);
        let level = levelFromScore(score);
        for (const v of members) {
          const labelled = levelFromLabel(v.database_specific?.severity);
          if (RANK[labelled] > RANK[level]) level = labelled;
        }
        if (group.ids.some((id) => id.startsWith('MAL-'))) level = 'CRITICAL';
        const aliases = [...(group.aliases ?? []), ...members.flatMap((v) => v.aliases ?? [])];
        findings.push({
          id: group.ids[0],
          package: pkg.package.name,
          version: pkg.package.version,
          cves: [...new Set(aliases.filter((a) => a.startsWith('CVE-')))],
          level,
          score,
          fixedIn: [...new Set(members.flatMap((v) => fixedVersions(v, pkg.package.name)))],
          summary: members[0]?.summary ?? '',
        });
      }
    }
  }
  return findings;
}

export function blockingFindings(osv) {
  return allFindings(osv).filter((f) => RANK[f.level] >= RANK.HIGH);
}

export function formatReport(osv) {
  const findings = allFindings(osv);
  const count = (level) => findings.filter((f) => f.level === level).length;
  const lines = [
    `Java dependency scan: ${findings.length} findings: ${count('CRITICAL')} critical, ${count('HIGH')} high, ` +
      `${count('MODERATE')} moderate, ${count('LOW')} low, ${count('UNKNOWN')} unknown.`,
  ];
  const sorted = [...findings].sort((a, b) => RANK[b.level] - RANK[a.level]);
  for (const f of sorted) {
    const cves = f.cves.length ? f.cves.join(', ') : 'no CVE';
    const fix = f.fixedIn.length ? `fixed in ${f.fixedIn.join(', ')}` : 'no fix listed';
    const score = f.score === null ? 'no score' : `score ${f.score}`;
    lines.push(`  ${f.level} ${f.package} ${f.version} ${f.id} (${cves}, ${score}) ${fix}`);
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  let osv;
  try {
    osv = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    console.error(`Could not read OSV-Scanner output from ${file}: ${err.message}`);
    process.exit(2);
  }
  let report;
  let blocking;
  try {
    report = formatReport(osv);
    blocking = blockingFindings(osv);
  } catch (err) {
    console.error(`Could not read OSV-Scanner output from ${file}: ${err.message}`);
    process.exit(2);
  }
  console.log(report);
  if (blocking.length) {
    console.error(`\n${blocking.length} high or critical finding(s). Bump the packages above to a fixed version.`);
    process.exit(1);
  }
  console.log('No high or critical findings.');
}
