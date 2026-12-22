/// <reference types="node" />
/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

// Zero-dependency tests: `npm test` (node:test, no jest).
// Turns three written rules into checks: every string the UI asks for exists
// in en.json, screens take their colours from theme.ts, and the theme's
// colour pairs really meet the 7:1 (AAA) contrast the app promises.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Colors } from '../theme.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = join(dir, name);
    if (statSync(join(root, rel)).isDirectory()) return sourceFiles(rel);
    return /\.tsx?$/.test(name) ? [rel] : [];
  });
}

const ui = [...sourceFiles('app'), ...sourceFiles('components')];
const en = JSON.parse(readFileSync(join(root, 'i18n', 'locales', 'en.json'), 'utf8')) as Record<
  string,
  Record<string, unknown>
>;

test('every translation key named in the source exists in en.json', () => {
  // Any quoted `namespace.key` whose namespace is a section of en.json. This
  // also covers keys passed around as data (button label keys, compat notes).
  const keyRe = new RegExp(`['"\`]((?:${Object.keys(en).join('|')})\\.[a-z0-9_]+)['"\`]`, 'g');
  const missing: string[] = [];
  for (const file of [...ui, 'lib/tv-database.ts']) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const m of text.matchAll(keyRe)) {
      const [ns, key] = String(m[1]).split('.') as [string, string];
      if (typeof en[ns]?.[key] !== 'string') missing.push(`${file}: ${ns}.${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('screens and components take colours from theme.ts, not hex literals', () => {
  const offenders: string[] = [];
  for (const file of ui) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const m of text.matchAll(/['"]#[0-9a-fA-F]{3,8}['"]/g)) {
      offenders.push(`${file}: ${m[0]}`);
    }
  }
  assert.deepEqual(offenders, []);
});

// WCAG 2.x relative luminance and contrast ratio.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

for (const [scheme, c] of Object.entries(Colors)) {
  // [text colour, what it sits on]
  const pairs: [string, string, string][] = [
    ['text on background', c.text, c.background],
    ['text on surface', c.text, c.surface],
    ['primaryText on primary', c.primaryText, c.primary],
    ['dangerText on danger', c.dangerText, c.danger],
    ['placeholder on surface', c.placeholder, c.surface],
  ];
  for (const [name, fg, bg] of pairs) {
    test(`${scheme}: ${name} is at least 7:1`, () => {
      const ratio = contrast(fg, bg);
      assert.ok(ratio >= 7, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    });
  }
}
