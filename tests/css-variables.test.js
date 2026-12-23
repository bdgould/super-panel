import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// An undefined custom property makes the whole declaration invalid, so the
// style silently falls back (borders turn white, backgrounds transparent).
// Every var(--x) in src must be defined in theme.css or set locally.

const SRC = path.resolve(__dirname, '../src');

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(css|jsx?)$/.test(entry.name) ? [full] : [];
  });
}

const files = sourceFiles(SRC).map(file => ({ file, text: fs.readFileSync(file, 'utf8') }));

// Definitions in CSS (--name:) and set from components ('--name': in style
// objects, or setProperty('--name', ...))
const defined = new Set();
for (const { text } of files) {
  for (const match of text.matchAll(/(--[a-z0-9-]+)\s*:/gi)) defined.add(match[1]);
  for (const match of text.matchAll(/['"](--[a-z0-9-]+)['"]/gi)) defined.add(match[1]);
}

describe('CSS custom properties', () => {
  it('every var() reference has a definition', () => {
    const missing = [];
    for (const { file, text } of files) {
      for (const match of text.matchAll(/var\((--[a-z0-9-]+)/gi)) {
        if (!defined.has(match[1])) missing.push(`${path.relative(SRC, file)}: ${match[1]}`);
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });
});
