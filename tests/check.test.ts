import test from 'node:test';
import assert from 'node:assert/strict';

import { checkLine, fixNewlines } from '../src/check.ts';

const NEWLINE = String.fromCharCode(10);
const BACKSLASH = String.fromCharCode(92);

test('accepts a complete JSON value', () => {
  const result = checkLine('{"ok":true,"items":[1,2,null]}');
  assert.equal(result.ok, true);
});

test('reports the first byte of a trailing comma', () => {
  const result = checkLine('{"a":1,}');
  assert.equal(result.ok, false);
  assert.equal(result.byte, 7);
  assert.match(result.message ?? '', /property name/);
});

test('reports a raw newline inside a string', () => {
  const raw = '{"msg":"a' + NEWLINE + 'b"}';
  const result = checkLine(raw);
  assert.equal(result.ok, false);
  assert.equal(result.byte, 9);
  assert.match(result.message ?? '', /control character/);
});

test('rejects leading zero numbers', () => {
  const result = checkLine('{"n":01}');
  assert.equal(result.ok, false);
  assert.equal(result.byte, 6);
});

test('escapes raw newlines only inside strings', () => {
  const input = '{"msg":"a' + NEWLINE + 'b"}' + NEWLINE + '{"next":1}' + NEWLINE;
  const fixed = fixNewlines(input);
  assert.equal(fixed.changes, 1);
  assert.equal(fixed.text, '{"msg":"a' + BACKSLASH + 'nb"}' + NEWLINE + '{"next":1}' + NEWLINE);
});
