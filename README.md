# json-mode-check

Model output often looks like JSON until one stray newline or trailing comma lands in the stream. `jmode` checks JSONL line by line and reports the first byte that breaks strict parsing.

## What it checks

- One complete JSON value per non-empty line.
- Strings with raw control characters, including literal newlines.
- Trailing commas, bad escapes, invalid numbers, and truncated arrays or objects.
- First failure only: file, line, column, and UTF-8 byte offset.

## Usage

```sh
npm install -g .
jmode out.jsonl
```

Sample failure:

```text
out.jsonl:2:14 byte 87: unescaped control character
```

Repair literal newlines inside strings:

```sh
jmode out.jsonl --fix-newlines
```

The repair is deliberately narrow. It escapes raw newline and carriage-return characters inside quoted strings, then validates the rewritten file. It does not add missing commas, close brackets, or invent data.

## Caveats

- Blank lines are skipped.
- Input is JSONL, not a pretty-printed JSON document.
- Byte offsets are UTF-8 offsets.
- A failed repair can still leave the original file unchanged if no newlines were found.
- The scanner accepts any top-level JSON value, not only objects.

## Tests

```sh
npm test
```
