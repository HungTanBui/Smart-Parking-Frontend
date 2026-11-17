// BugRepro A11Y-09: status colours used as badge/button backgrounds with white text fail WCAG 1.4.3 (4.5:1).
//   src/index.css:151 --status-avail #10B981 (2.54:1) and :153 --status-res #F59E0B (2.14:1 measured, staff badges)
//   owner: Cao Duc Phat. Plain-TS contrast math: jsdom cannot compute rendered colours.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const css = readFileSync(path.resolve(import.meta.dirname, '../../index.css'), 'utf8');
// First :root block (default theme) – the one the staff status badges render with.
const rootBlock = css.slice(css.indexOf(':root,'), css.indexOf('[data-theme="light"]'));
const cssVar = (name: string) => {
  const m = rootBlock.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`CSS variable ${name} not found in index.css`);
  return m[1];
};

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('[BugRepro][A11Y-09] status badge colour contrast >= 4.5:1', () => {
  for (const name of ['--status-avail', '--status-res']) {
    it(`${name} background with --on-primary text`, () => {
      const ratio = contrast(cssVar(name), cssVar('--on-primary'));
      expect(ratio, `A11Y-09: ${name} vs --on-primary is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    });
  }
});
