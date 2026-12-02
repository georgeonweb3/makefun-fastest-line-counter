// Fastest Line Counter: 64 MiB Through Node 22 — make.fun entry (Node 22, program reads stdin).
//
// Task (bounty brief, fetched live 2026-12-02): read text from stdin, write three things
// to stdout: how many lines the input has, how many of those lines are distinct, and the
// most repeated line with its count, choosing the line smallest in byte order on a tie.
// Inputs up to 64 MiB. Exact-match gate on hidden tests; least CPU time wins among passes.
//
// === SEMANTICS (single place to flip when the kit RULES.txt confirms the contract) ===
// Source: bounty page brief (live) + defensive defaults below. Kit contract wins on arrival.
// - A line is a maximal run of bytes ending at \n (0x0A). The \n itself is not part of the line.
// - If the input is non-empty and does not end with \n, the final partial run is a line.
// - Empty input has 0 lines. Empty lines (consecutive \n, or a leading \n) are lines ("").
// - CRLF: STRIP_CR=false (pure byte semantics; \r stays part of the line). Flip to true to
//   treat \r\n as the terminator (strip one trailing \r per line).
// - Distinct/mode compare lines as raw bytes. Tie for most-repeated: smallest in byte order
//   (unsigned lexicographic, shorter prefix first), per the brief.
// - Output (formatOutput below): "<total>\n<distinct>\n<count> <most-repeated line>\n".
//   Empty input: "0\n0\n0 \n" (count 0, empty line).
//
// === ALGORITHM ===
// Whole-input Buffer (stdin concat / readFileSync). One pass: locate \n with the fastest
// measured scanner (LC_SCAN=indexOf|byte|swar; default set from benchmarks), hash each
// line's bytes in place (no per-line string allocation), count in a custom open-addressing
// hash table keyed by (offset,length) slices of the input buffer. Byte equality via native
// Buffer.compare (memcmp). Final scan picks max count with byte-order tie-break.
// Deterministic: output depends only on input bytes (no clock, no randomness).

import { readFileSync } from "node:fs";

const STRIP_CR = false; // flip if kit says CRLF lines exclude \r
const NL = 0x0a;
const CR = 0x0d;

function formatOutput(total: number, distinct: number, best: Buffer, bestCount: number): Buffer {
  // "<total>\n<distinct>\n<count> <line>\n" — line bytes emitted verbatim.
  const head = Buffer.from(`${total}\n${distinct}\n${bestCount} `, "ascii");
  return Buffer.concat([head, best, Buffer.from("\n", "ascii")]);
}

// ---- hash table over line slices ----
class LineTable {
  cap: number;
  mask: number;
  size = 0;
  hashes: Uint32Array;
  starts: Int32Array;
  lens: Int32Array;
  counts: Int32Array;
  buf: Buffer;

  constructor(buf: Buffer, estLines: number) {
    this.buf = buf;
    let cap = 1 << 16;
    while (cap < estLines * 2 && cap < (1 << 24)) cap <<= 1;
    this.cap = cap;
    this.mask = cap - 1;
    this.hashes = new Uint32Array(cap);
    this.starts = new Int32Array(cap);
    this.lens = new Int32Array(cap);
    this.counts = new Int32Array(cap);
  }

  grow(): void {
    const oldH = this.hashes, oldS = this.starts, oldL = this.lens, oldC = this.counts;
    const cap = this.cap << 1;
    this.cap = cap;
    this.mask = cap - 1;
    this.hashes = new Uint32Array(cap);
    this.starts = new Int32Array(cap);
    this.lens = new Int32Array(cap);
    this.counts = new Int32Array(cap);
    for (let i = 0; i < oldH.length; i++) {
      if (oldC[i] === 0) continue;
      let idx = oldH[i] & this.mask;
      while (this.counts[idx] !== 0) idx = (idx + 1) & this.mask;
      this.hashes[idx] = oldH[i];
      this.starts[idx] = oldS[i];
      this.lens[idx] = oldL[i];
      this.counts[idx] = oldC[i];
    }
  }

  add(start: number, len: number): void {
    const buf = this.buf;
    // hash: 4-byte chunks, FNV-style multiply, avalanche
    let h = (0x811c9dc5 ^ len) >>> 0;
    const end = start + len;
    let i = start;
    const end4 = start + (len & ~3);
    while (i < end4) {
      h ^= buf.readUInt32LE(i);
      h = Math.imul(h, 0x01000193);
      i += 4;
    }
    while (i < end) {
      h ^= buf[i];
      h = Math.imul(h, 0x01000193);
      i++;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h >>>= 0;

    let idx = h & this.mask;
    for (;;) {
      const c = this.counts[idx];
      if (c === 0) {
        this.hashes[idx] = h;
        this.starts[idx] = start;
        this.lens[idx] = len;
        this.counts[idx] = 1;
        this.size++;
        if (this.size * 10 > this.cap * 7) this.grow();
        return;
      }
      if (this.hashes[idx] === h && this.lens[idx] === len) {
        const s2 = this.starts[idx];
        if (len === 0 || buf.compare(buf, s2, s2 + len, start, start + len) === 0) {
          this.counts[idx] = c + 1;
          return;
        }
      }
      idx = (idx + 1) & this.mask;
    }
  }
}

function emit(table: LineTable, buf: Buffer, start: number, end: number): void {
  let e = end;
  if (STRIP_CR && e > start && buf[e - 1] === CR) e--;
  table.add(start, e - start);
}

function scanIndexOf(buf: Buffer, table: LineTable): number {
  let total = 0;
  let pos = 0;
  for (;;) {
    const nl = buf.indexOf(NL, pos);
    if (nl === -1) break;
    emit(table, buf, pos, nl);
    total++;
    pos = nl + 1;
  }
  if (pos < buf.length) {
    emit(table, buf, pos, buf.length);
    total++;
  }
  return total;
}

function scanByte(buf: Buffer, table: LineTable): number {
  let total = 0;
  let start = 0;
  const n = buf.length;
  for (let i = 0; i < n; i++) {
    if (buf[i] === NL) {
      emit(table, buf, start, i);
      total++;
      start = i + 1;
    }
  }
  if (start < n) {
    emit(table, buf, start, n);
    total++;
  }
  return total;
}

const ONES64 = 0x0101010101010101n;
const HIGHS64 = 0x8080808080808080n;
const NL64 = 0x0a0a0a0a0a0a0a0an;

function scanSwar(buf: Buffer, table: LineTable): number {
  let total = 0;
  let start = 0;
  const n = buf.length;
  const n8 = n & ~7;
  let i = 0;
  while (i < n8) {
    const x = buf.readBigUInt64LE(i) ^ NL64;
    const found = (x - ONES64) & ~x & HIGHS64;
    if (found !== 0n) {
      // at least one \n in this word: resolve byte by byte
      for (let j = 0; j < 8; j++) {
        if (buf[i + j] === NL) {
          emit(table, buf, start, i + j);
          total++;
          start = i + j + 1;
        }
      }
    }
    i += 8;
  }
  while (i < n) {
    if (buf[i] === NL) {
      emit(table, buf, start, i);
      total++;
      start = i + 1;
    }
    i++;
  }
  if (start < n) {
    emit(table, buf, start, n);
    total++;
  }
  return total;
}

function solve(buf: Buffer): Buffer {
  const est = Math.max(1024, Math.min(1 << 22, (buf.length / 16) | 0));
  const table = new LineTable(buf, est);
  const mode = process.env.LC_SCAN ?? "indexOf";
  let total: number;
  if (mode === "byte") total = scanByte(buf, table);
  else if (mode === "swar") total = scanSwar(buf, table);
  else total = scanIndexOf(buf, table);

  // pick most repeated; tie -> smallest in byte order
  let bestCount = 0;
  let bestStart = 0;
  let bestLen = 0;
  for (let i = 0; i < table.cap; i++) {
    const c = table.counts[i];
    if (c === 0) continue;
    if (c > bestCount) {
      bestCount = c;
      bestStart = table.starts[i];
      bestLen = table.lens[i];
    } else if (c === bestCount) {
      const s = table.starts[i];
      const l = table.lens[i];
      // buf.compare(target, tStart, tEnd, sStart, sEnd) compares source range vs target range;
      // source = candidate (s..s+l), target = current best -> <0 means candidate is smaller.
      if (buf.compare(buf, bestStart, bestStart + bestLen, s, s + l) < 0) {
        bestStart = s;
        bestLen = l;
      }
    }
  }
  const best = buf.subarray(bestStart, bestStart + bestLen);
  return formatOutput(total, table.size, best, bestCount);
}

function main(): void {
  const path = process.argv[2] ?? process.env.MAKEFUN_INPUT;
  const buf = path ? readFileSync(path) : readFileSync(0);
  process.stdout.write(solve(buf));
}

main();
