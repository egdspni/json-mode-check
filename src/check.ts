export interface CheckResult {
  ok: boolean;
  byte?: number;
  line?: number;
  column?: number;
  message?: string;
}

export interface FixResult {
  text: string;
  changes: number;
}

const NEWLINE = String.fromCharCode(10);
const CARRIAGE = String.fromCharCode(13);
const BACKSLASH = String.fromCharCode(92);
const QUOTE = String.fromCharCode(34);
const ESCAPES = new Set([QUOTE, BACKSLASH, '/', 'b', 'f', 'n', 'r', 't']);

class SyntaxErrorAt extends Error {
  index: number;

  constructor(index: number, message: string) {
    super(message);
    this.index = index;
  }
}

function fail(text: string, index: number, message: string): CheckResult {
  const before = text.slice(0, index);
  const lines = before.split(NEWLINE);
  return {
    ok: false,
    byte: Buffer.byteLength(before, 'utf8'),
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
    message,
  };
}

function skipWhitespace(text: string, start: number): number {
  let index = start;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code !== 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) break;
    index += 1;
  }
  return index;
}

function parseString(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length) {
    const ch = text[index];
    if (ch === QUOTE) return index + 1;
    if (ch.charCodeAt(0) < 0x20) {
      throw new SyntaxErrorAt(index, 'unescaped control character');
    }
    if (ch === BACKSLASH) {
      index += 1;
      if (index >= text.length) throw new SyntaxErrorAt(start, 'unterminated escape');
      const esc = text[index];
      if (esc === 'u') {
        if (index + 4 >= text.length) throw new SyntaxErrorAt(index, 'short unicode escape');
        const hex = text.slice(index + 1, index + 5);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new SyntaxErrorAt(index, 'invalid unicode escape');
        index += 5;
        continue;
      }
      if (!ESCAPES.has(esc)) throw new SyntaxErrorAt(index, 'invalid escape');
    }
    index += 1;
  }
  throw new SyntaxErrorAt(start, 'unterminated string');
}

function parseNumber(text: string, start: number): number {
  const match = /^-?(?:0|[1-9][0-9]*)(?:[.][0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(text.slice(start));
  if (match === null) throw new SyntaxErrorAt(start, 'invalid number');
  return start + match[0].length;
}

function parseLiteral(text: string, start: number, literal: string): number {
  if (text.slice(start, start + literal.length) !== literal) {
    throw new SyntaxErrorAt(start, `expected ${literal}`);
  }
  return start + literal.length;
}

function parseArray(text: string, start: number, depth: number): number {
  let index = skipWhitespace(text, start + 1);
  if (text[index] === ']') return index + 1;
  while (index < text.length) {
    index = parseValue(text, index, depth + 1);
    index = skipWhitespace(text, index);
    if (text[index] === ']') return index + 1;
    if (text[index] !== ',') throw new SyntaxErrorAt(index, 'expected comma or closing bracket');
    index = skipWhitespace(text, index + 1);
  }
  throw new SyntaxErrorAt(start, 'unterminated array');
}

function parseObject(text: string, start: number, depth: number): number {
  let index = skipWhitespace(text, start + 1);
  if (text[index] === '}') return index + 1;
  while (index < text.length) {
    if (text[index] !== QUOTE) throw new SyntaxErrorAt(index, 'expected property name');
    index = parseString(text, index);
    index = skipWhitespace(text, index);
    if (text[index] !== ':') throw new SyntaxErrorAt(index, 'expected colon');
    index = parseValue(text, index + 1, depth + 1);
    index = skipWhitespace(text, index);
    if (text[index] === '}') return index + 1;
    if (text[index] !== ',') throw new SyntaxErrorAt(index, 'expected comma or closing brace');
    index = skipWhitespace(text, index + 1);
  }
  throw new SyntaxErrorAt(start, 'unterminated object');
}

function parseValue(text: string, start: number, depth: number): number {
  if (depth > 128) throw new SyntaxErrorAt(start, 'nesting limit exceeded');
  const index = skipWhitespace(text, start);
  const ch = text[index];
  if (ch === QUOTE) return parseString(text, index);
  if (ch === '{') return parseObject(text, index, depth);
  if (ch === '[') return parseArray(text, index, depth);
  if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNumber(text, index);
  if (ch === 't') return parseLiteral(text, index, 'true');
  if (ch === 'f') return parseLiteral(text, index, 'false');
  if (ch === 'n') return parseLiteral(text, index, 'null');
  throw new SyntaxErrorAt(index, 'expected JSON value');
}

export function checkLine(text: string): CheckResult {
  try {
    const start = skipWhitespace(text, 0);
    if (start >= text.length) throw new SyntaxErrorAt(start, 'empty input');
    const end = skipWhitespace(text, parseValue(text, start, 0));
    if (end < text.length) throw new SyntaxErrorAt(end, 'unexpected trailing character');
    return { ok: true };
  } catch (error) {
    if (error instanceof SyntaxErrorAt) return fail(text, error.index, error.message);
    throw error;
  }
}

export function fixNewlines(text: string): FixResult {
  let out = '';
  let inString = false;
  let escaped = false;
  let changes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (!inString) {
      out += ch;
      if (ch === QUOTE) inString = true;
      continue;
    }
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === BACKSLASH) {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === QUOTE) {
      out += ch;
      inString = false;
      continue;
    }
    if (ch === NEWLINE) {
      out += BACKSLASH + 'n';
      changes += 1;
      continue;
    }
    if (ch === CARRIAGE) {
      out += BACKSLASH + 'r';
      changes += 1;
      continue;
    }
    out += ch;
  }
  return { text: out, changes };
}
