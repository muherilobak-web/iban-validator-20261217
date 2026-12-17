import fs from "node:fs";

// Head-phase byte classes: digit d -> d<<7, letter (either case) with
// value v (10..35) -> v<<7, space -> -2, LF -> -3, anything else
// (punctuation, control, non-ASCII bytes) -> -1.
const P = new Int16Array(256).fill(-1);
for (let i = 0; i < 10; i++) P[48 + i] = i << 7;
for (let i = 0; i < 26; i++) {
  P[65 + i] = (10 + i) << 7;
  P[97 + i] = (10 + i) << 7;
}
P[32] = -2;
P[10] = -3;

// Body transition table: TR[(rem << 8) + byte] is the next mod-97
// remainder after feeding that byte (digit: rem*10+d, letter:
// rem*100+v, all mod 97), or 97 for space, 98 for LF, 99 for a byte
// that can never appear in a valid IBAN. One load per body byte.
const TR = new Uint8Array(97 * 256).fill(99);
for (let rem = 0; rem < 97; rem++) {
  const base = rem << 8;
  TR[base + 32] = 97;
  TR[base + 10] = 98;
  const dBase = (rem * 10) % 97;
  for (let d = 0; d < 10; d++) {
    const t = dBase + d;
    TR[base + 48 + d] = t >= 97 ? t - 97 : t;
  }
  const lBase = (rem * 3 + 10) % 97;
  for (let l = 0; l < 26; l++) {
    const t = lBase + l;
    const u = t >= 97 ? t - 97 : t;
    TR[base + 65 + l] = u;
    TR[base + 97 + l] = u;
  }
}

const names = fs.readdirSync("/input");
let name = "";
for (let i = 0; i < names.length; i++) {
  if (names[i].endsWith(".in")) { name = names[i]; break; }
}
if (name === "" && names.length > 0) name = names[0];

if (name !== "") {
  // Read the input into a buffer with one spare byte, then plant an
  // LF sentinel at the end: a final line without a trailing LF is
  // then terminated exactly like any other line, and the scan loops
  // need no end-of-buffer checks.
  const fd = fs.openSync("/input/" + name, "r");
  const size = fs.fstatSync(fd).size;
  const buf = Buffer.allocUnsafe(size + 1);
  let n = 0;
  while (n < size) {
    const r = fs.readSync(fd, buf, n, size - n, n);
    if (r === 0) break;
    n += r;
  }
  fs.closeSync(fd);
  buf[n] = 10;

  // Output is at most 11 bytes per line. Input length is a generous
  // first guess; a file of bare LFs expands, so grow if ever needed.
  // Invariant: op + 11 <= cap before every emit.
  let cap = n > 64 ? n + 16 : 64;
  let out = Buffer.allocUnsafe(cap);
  let op = 0;

  function inv(a, c) {
    out[op] = a; out[op + 1] = c; out[op + 2] = 32; out[op + 3] = 73;
    out[op + 4] = 78; out[op + 5] = 86; out[op + 6] = 65; out[op + 7] = 76;
    out[op + 8] = 73; out[op + 9] = 68; out[op + 10] = 10; op += 11;
    if (op + 11 > cap) {
      const nb = Buffer.allocUnsafe(cap * 2);
      nb.set(out.subarray(0, op));
      out = nb; cap *= 2;
    }
  }
  function val(a, c) {
    out[op] = a; out[op + 1] = c; out[op + 2] = 32; out[op + 3] = 86;
    out[op + 4] = 65; out[op + 5] = 76; out[op + 6] = 73; out[op + 7] = 68;
    out[op + 8] = 10; op += 9;
    if (op + 11 > cap) {
      const nb = Buffer.allocUnsafe(cap * 2);
      nb.set(out.subarray(0, op));
      out = nb; cap *= 2;
    }
  }

  let i = 0;
  while (i < n) {
    let pos = 0;   // stripped characters seen on this line
    let head = 0;  // first 4 chars expanded to 6 decimal digits: LLDD
    let rem = 0;   // mod-97 remainder of the body (chars from pos 4 on)
    let c0 = 88;   // 'X'
    let c1 = 88;

    // Head phase: two letters, then two digits; spaces anywhere.
    while (pos < 4) {
      const p = P[buf[i]];
      if (p >= 0) {
        const v = p >> 7;
        if (pos < 2) {
          if (v < 10) {
            inv(88, 88);
            i = buf.indexOf(10, i + 1) + 1;
            pos = -1;
            break;
          }
          if (pos === 0) c0 = v + 55; else c1 = v + 55;
          head = head * 100 + v;
          pos++; i++;
        } else {
          if (v > 9) {
            inv(c0, c1);
            i = buf.indexOf(10, i + 1) + 1;
            pos = -1;
            break;
          }
          head = head * 10 + v;
          pos++; i++;
        }
      } else if (p === -2) {
        i++;
      } else if (p === -3) {
        if (pos >= 2) inv(c0, c1); else inv(88, 88);
        i++;
        pos = -1;
        break;
      } else {
        if (pos >= 2) inv(c0, c1); else inv(88, 88);
        i = buf.indexOf(10, i + 1) + 1;
        pos = -1;
        break;
      }
    }
    if (pos === -1) continue;

    // Body phase: one transition-table load per byte. The rotated
    // value is body * 10^6 + head and 10^6 mod 97 = 27, so the head
    // remainder folds in at the end with no second pass.
    while (true) {
      const t = TR[(rem << 8) + buf[i]];
      if (t < 97) {
        if (pos === 34) {
          // 35th stripped character: length alone kills the line.
          inv(c0, c1);
          i = buf.indexOf(10, i + 1) + 1;
          break;
        }
        rem = t;
        pos++; i++;
      } else if (t === 97) {
        i++;
      } else if (t === 98) {
        if (pos >= 15 && (rem * 27 + head) % 97 === 1) val(c0, c1);
        else inv(c0, c1);
        i++;
        break;
      } else {
        inv(c0, c1);
        i = buf.indexOf(10, i + 1) + 1;
        break;
      }
    }
  }

  const outName = name.endsWith(".in") ? name.slice(0, -3) + ".out" : name + ".out";
  try {
    fs.writeFileSync("/output/" + outName, out.subarray(0, op));
  } catch (e) {
    if (e && e.code === "ENOENT") {
      fs.mkdirSync("/output", { recursive: true });
      fs.writeFileSync("/output/" + outName, out.subarray(0, op));
    } else {
      throw e;
    }
  }
}
