# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun bounty u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9) [![make.fun rank for muherilobak-web/iban-validator-20261217 in u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/muherilobak-web/iban-validator-20261217/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9) [![make.fun reward for muherilobak-web/iban-validator-20261217 in u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/muherilobak-web/iban-validator-20261217/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

A single-file Node program that validates IBAN checksums in bulk, built
for raw CPU speed. It reads one input file from `/input/<id>.in` and
writes one answer per line to `/output/<id>.out`: `<CC> VALID` or
`<CC> INVALID`, where `CC` is the first two stripped characters when
both are letters A-Z, otherwise `XX`.

Each line is stripped of spaces and uppercased, then checked for the
IBAN shape (two letters, two digits, then alphanumerics, total length
15-34) and the ISO 13616 mod-97 checksum.

## How it is fast

- One pass over the raw input bytes; no string decoding, no regex, no
  BigInt, no per-line allocation.
- The first four characters are folded into a six-digit head value
  while scanning; the body remainder is tracked separately and combined
  at end of line via `10^6 mod 97 = 27`, so no line is ever rescanned.
- The body loop is a single precomputed transition-table load per byte:
  `nextRemainder = TR[(remainder << 8) + byte]`, with sentinel values
  for space, LF, and impossible bytes.
- An LF sentinel planted after the last input byte removes all
  end-of-buffer checks from the scan loops and makes a final line
  without a trailing LF behave like any other line.
- A line that is already certainly invalid (bad byte, wrong pattern
  position, 35th stripped character) is skipped with a native
  `Buffer.indexOf` search for the next LF.
- Output bytes are written directly into a preallocated buffer that
  grows by doubling only if a file of very short lines ever needs it.

## Run

```sh
node main.ts
```

The program takes no arguments: it finds the `.in` file in `/input`,
validates it, and writes the matching `.out` file in `/output`
(creating `/output` if needed). Node.js standard library only.
