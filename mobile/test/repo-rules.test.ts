// Project rules that used to live as prose in CLAUDE.md, checked mechanically (was backend/tests/test_repo_rules.py).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { test } from 'node:test';

const MOBILE = resolve(import.meta.dirname, '..');
const SRC = join(MOBILE, 'src');
const files = (dir: string, ext: RegExp): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(dir, e.name), ext) : ext.test(e.name) ? [join(dir, e.name)] : []);
const read = (f: string) => readFileSync(f, 'utf-8');

/** Source lines with comments blanked out (newlines kept, so line numbers stay right). */
function* codeLines(): Generator<[string, string]> {
  for (const f of files(SRC, /\.tsx?$/)) {
    // shortcut: a '//' inside a string (a URL) also blanks the rest of that line; fine for these checks.
    const code = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => '\n'.repeat(m.split('\n').length - 1));
    for (const [i, line] of code.split('\n').entries()) yield [`${relative(MOBILE, f)}:${i + 1}`, line];
  }
}
const hits = (re: RegExp, skip = (_w: string, _l: string) => false) =>
  [...codeLines()].filter(([w, l]) => re.test(l) && !skip(w, l)).map(([w]) => w);

test('the app never calls anything safe', () => {
  // Batch checks say NO_ALERT_FOUND_IN_CHECKED_SOURCES, never "safe".
  assert.deepEqual(hits(/\bsafe\b|\bsafety\b/i, (_w, l) => l.includes('SafeArea')), []);
});

test('no interaction checker in the app', () => {
  // Moved to the medbuddy-interactions project on 4 Dec 2026; MedBuddy is a tracker only.
  assert.deepEqual(hits(/interaction|check_outcome|duplicate.ingredient/i), []);
});

test('no streaks', () => {
  // 10 Dec 2026: a dose "streak" turns medicine into a game to keep winning; the timeline shows taken / missed only.
  assert.deepEqual(hits(/streak/i), []);
});

test('batch outcomes match between the types and core/batches.ts', () => {
  const union = read(join(SRC, 'lib', 'api.ts')).match(/type BatchStatus = ([^;]+);/)![1];
  const types = new Set([...union.matchAll(/'(\w+)'/g)].map((m) => m[1]));
  assert.deepEqual(types, new Set(['ALERT_FOUND', 'NO_ALERT_FOUND_IN_CHECKED_SOURCES', 'NOT_CHECKED']));
  const core = read(join(SRC, 'lib', 'core', 'batches.ts'));
  assert.deepEqual(new Set([...core.matchAll(/export const \w+ = '(\w+)'/g)].map((m) => m[1])), types);
});

test('only updates.ts may use the network', () => {
  // Offline plan: health data never leaves the phone. updates.ts (Phase 7) checks GitHub Releases.
  assert.deepEqual(hits(/\bfetch\(|XMLHttpRequest|WebSocket\(/, (w) => w.startsWith(join('src', 'lib', 'updates.ts'))), []);
});

/** Each <Pressable ...> style opening tag, braces balanced so `=>` doesn't end it. */
function* openingTags(src: string): Generator<[number, string]> {
  for (const m of src.matchAll(/<(Pressable|TouchableOpacity|TextInput|Switch)\b/g)) {
    let depth = 0, i = m.index! + m[0].length;
    while (i < src.length && !(src[i] === '>' && depth === 0 && src[i - 1] !== '=')) {
      depth += src[i] === '{' ? 1 : src[i] === '}' ? -1 : 0;
      i++;
    }
    yield [src.slice(0, m.index).split('\n').length, src.slice(m.index, i)];
  }
}

test('every interactive element has a testID', () => {
  const missing = files(SRC, /\.tsx$/).flatMap((f) => [...openingTags(read(f))]
    // {...props} forwards the caller's testID; a scrim is the tap-outside-to-close backdrop.
    .filter(([, tag]) => !tag.includes('testID') && !tag.includes('{...props}') && !tag.includes('st.scrim'))
    .map(([n]) => `${relative(MOBILE, f)}:${n}`));
  assert.deepEqual(missing, [], 'add a testID (agent-device targets elements by id)');
});

test('e2e flows follow the replay rules', () => {
  const problems: string[] = [];
  for (const f of files(join(MOBILE, 'e2e', 'flows'), /\.ad$/).sort()) {
    const lines = read(f).split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
    const name = relative(MOBILE, f);
    if (lines[0] !== 'context platform=android') problems.push(`${name}: first line must be 'context platform=android'`);
    // Replays resolve a target once, so each press/fill needs a wait just before it.
    lines.slice(1).forEach((l, i) => {
      if (/^(press|fill) /.test(l) && !/^wait |^scroll .*--until/.test(lines[i])) problems.push(`${name}: no wait before \`${l}\``);
    });
  }
  assert.deepEqual(problems, []);
});
