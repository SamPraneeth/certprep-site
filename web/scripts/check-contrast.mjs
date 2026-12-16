// Checks that the colour pairs the site uses for text and focus rings meet WCAG 2.1 AA,
// in both the light and the dark palette of src/styles.css. Runs before the unit tests (npm test).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('../src/styles.css', import.meta.url)), 'utf8');

/** The custom properties set in the first block that matches `start` (for example ":root{"). */
function tokens(start) {
  const at = css.indexOf(start);
  if (at < 0) throw new Error(`No "${start}" block in styles.css`);
  const body = css.slice(at + start.length, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map(m => [m[1], m[2]]));
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [text or ring, background, minimum]: 4.5 for body text, 3 for focus rings and large text.
const PAIRS = [
  ['ink', 'bg', 4.5], ['ink', 'card', 4.5], ['ink', 'subtle', 4.5], ['ink', 'soft', 4.5], ['ink', 'badbg', 4.5],
  ['mut', 'bg', 4.5], ['mut', 'card', 4.5], ['mut', 'subtle', 4.5],
  ['act', 'bg', 4.5], ['act', 'card', 4.5], ['act', 'soft', 4.5], ['on', 'act', 4.5],
  ['bad', 'card', 4.5], ['bad', 'badbg', 4.5], ['warn', 'warnbg', 4.5], ['warn', 'card', 4.5],
  ['info', 'infobg', 4.5], ['ok', 'okbg', 4.5],
  ['ring', 'bg', 3], ['ring', 'card', 3], ['ring', 'soft', 3], ['foot-ink', 'foot', 4.5],
  // The footer sets --ring to --foot-ink, so its focus ring is checked by the pair above. Field borders: WCAG 1.4.11.
  ['field', 'card', 3], ['field', 'bg', 3],
];

const light = tokens(':root{');
const dark = { ...light, ...tokens('@media (prefers-color-scheme:dark){:root{') };
const failures = [];
for (const [name, palette] of [['light', light], ['dark', dark]]) {
  for (const [fg, bg, min] of PAIRS) {
    if (!palette[fg] || !palette[bg]) { failures.push(`${name}: --${fg} or --${bg} is missing`); continue; }
    const r = ratio(palette[fg], palette[bg]);
    if (r < min) failures.push(`${name}: --${fg} ${palette[fg]} on --${bg} ${palette[bg]} is ${r.toFixed(2)}:1, needs ${min}:1`);
  }
}
if (failures.length) {
  console.error('Colour contrast check failed:\n  ' + failures.join('\n  '));
  process.exit(1);
}
console.log(`Colour contrast check passed: ${PAIRS.length} pairs in the light and dark palettes.`);
