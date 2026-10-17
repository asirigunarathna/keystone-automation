/**
 * Flags personal-data patterns in test code and fixtures (rule DAT-001, docs/test-data-policy.md):
 * emails outside reserved test domains, Luhn-valid payment card numbers, IBAN-shaped values.
 * A line may opt out with `pii-allow: <reason>` after review. Part of `npm run verify`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';

// Keystone's layout and a client framework's (domains, shared, perf, suites, manual), so DAT-001 holds
// in every client's own test code too (#610).
const DIRS = ['clients', 'tests', 'compose', 'catalogue', 'domains', 'shared', 'perf', 'suites', 'manual'];
const EXT = /\.(ts|js|mjs|json|ya?ml|md|csv|har|txt)$/;
// Reserved test domains, plus test-inbox services whose every address is a disposable test inbox (#260).
const RESERVED =
  /@(?:[\w-]+\.)*(?:example\.(?:com|org|net)|[\w-]+\.(?:test|invalid|example)|localhost|mailosaur\.net)$/i;

const luhn = (digits) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
};

const CHECKS = [
  {
    name: 'email outside reserved test domains',
    find: (line) =>
      (line.match(/[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/g) ?? []).filter(
        (e) => !RESERVED.test(e) && !/^[\w.+-]+@[\d.]+$/.test(e),
      ),
  },
  {
    name: 'payment card number (Luhn-valid)',
    find: (line) =>
      (line.match(/\b(?:\d[ -]?){13,19}\b/g) ?? [])
        .map((m) => m.replace(/[ -]/g, ''))
        .filter((d) => d.length >= 13 && luhn(d) && !/^(\d)\1+$/.test(d)),
  },
  { name: 'IBAN', find: (line) => line.match(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}\b/g) ?? [] },
];

function* files(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) yield* files(full);
    else if (EXT.test(entry)) yield full;
  }
}

const findings = [];
for (const dir of DIRS) {
  for (const file of files(path.join(root, dir))) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (line.includes('pii-allow:')) return;
        for (const check of CHECKS) {
          for (const hit of check.find(line))
            findings.push(`${path.relative(root, file)}:${i + 1}  ${check.name}: ${hit}`);
        }
      });
  }
}
if (findings.length) {
  console.error(
    `pii-check: ${findings.length} finding(s) (docs/test-data-policy.md)\n${findings.join('\n')}`,
  );
  process.exit(1);
}
