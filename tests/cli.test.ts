import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const NEWLINE = String.fromCharCode(10);
const BACKSLASH = String.fromCharCode(92);
const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

function run(args: string[]) {
  return spawnSync(process.execPath, ['--experimental-strip-types', cli, ...args], { encoding: 'utf8' });
}

test('exits zero for valid jsonl', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jmode-'));
  const file = join(dir, 'out.jsonl');
  writeFileSync(file, '{"ok":true}' + NEWLINE + '{"ok":false}' + NEWLINE);
  const result = run([file]);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0);
});

test('reports the global byte offset', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jmode-'));
  const file = join(dir, 'out.jsonl');
  writeFileSync(file, '{"ok":true}' + NEWLINE + '{"bad":}' + NEWLINE);
  const result = run([file]);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /out[.]jsonl:2:8 byte 19:/);
});

test('fixes raw newlines and validates the rewrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jmode-'));
  const file = join(dir, 'out.jsonl');
  writeFileSync(file, '{"msg":"a' + NEWLINE + 'b"}' + NEWLINE);
  const result = run([file, '--fix-newlines']);
  const fixed = readFileSync(file, 'utf8');
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0);
  assert.equal(fixed, '{"msg":"a' + BACKSLASH + 'nb"}' + NEWLINE);
});
