#!/usr/bin/env -S node --experimental-strip-types
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { checkLine, fixNewlines } from './check.ts';

const NEWLINE = String.fromCharCode(10);
const USAGE = 'usage: jmode <file.jsonl> [--fix-newlines] [--quiet]';

function usage(message?: string): never {
  if (message !== undefined) console.error(`jmode: ${message}`);
  console.error(USAGE);
  process.exit(2);
}

const parsed = parseArgs({
  args: process.argv.slice(2),
  options: {
    'fix-newlines': { type: 'boolean', default: false },
    quiet: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
  allowPositionals: true,
});

if (parsed.values.help) {
  console.log(USAGE);
  process.exit(0);
}

const file = parsed.positionals[0];
if (file === undefined) usage('missing input file');

let text: string;
try {
  text = readFileSync(file, 'utf8');
} catch {
  usage(`cannot read ${file}`);
}

if (parsed.values['fix-newlines']) {
  const fixed = fixNewlines(text);
  if (fixed.changes > 0) {
    writeFileSync(file, fixed.text);
    if (!parsed.values.quiet) console.error(`fixed ${fixed.changes} newline escape(s) in ${file}`);
    text = fixed.text;
  }
}

const lines = text.split(NEWLINE);
let offset = 0;
let failed = false;
for (let index = 0; index < lines.length; index += 1) {
  const line = lines[index];
  if (line.trim() === '') {
    offset += Buffer.byteLength(line, 'utf8') + 1;
    continue;
  }
  const result = checkLine(line);
  if (!result.ok) {
    const byte = offset + (result.byte ?? 0);
    if (!parsed.values.quiet) {
      console.error(`${file}:${index + 1}:${result.column ?? 1} byte ${byte}: ${result.message ?? 'invalid JSON'}`);
    }
    failed = true;
    break;
  }
  offset += Buffer.byteLength(line, 'utf8') + 1;
}

process.exit(failed ? 1 : 0);
