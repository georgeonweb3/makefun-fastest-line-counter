// Fastest Line Counter: 64 MiB Through Node 22 — make.fun entry (Node 22).
//
// Kit contract (RULES.txt, verified 2026-12-02):
// - File I/O, not stdio: read the case from /input/<id>.in (the only file in
//   /input), write the answer to /output/<id>.out. Stdin is closed and stdout
//   is not read by the grader. (Local fallback: argv path or stdin -> stdout,
//   used only when /input holds no case file.)
// - A line break is LF, or CR followed by LF (CRLF). Each break ends a line;
//   text not ending with a break has one final line after the last break.
//   A text ending with a break has no empty line after it.
// - A line is every byte between its breaks, break excluded: the CR of a CRLF
//   is not part of the line; spaces/tabs at either end are part of it. Lines
//   compare as raw bytes (UTF-8 encoding differences count).
// - Answer is three lines: total lines, distinct lines, then the most
//   repeated line, one space, its count ("<line> <count>"; the empty line
//   gives " 3"). Ties go to the line smallest in byte order (unsigned
//   lexicographic over UTF-8 bytes, shorter prefix first) — not UTF-16 order.
// - Inputs: UTF-8, at least one line, at most 64 MiB; CR only before LF.
//
// Algorithm: whole-input Buffer, one pass. Newlines located with native
// Buffer.indexOf (memchr); each line's bytes hashed in place (no per-line
// string allocation) into a custom open-addressing table keyed by
// (offset, length) slices of the input buffer; byte equality via native
// Buffer.compare (memcmp). Final scan picks the max count with byte-order
// tie-break. Deterministic: output depends only on input bytes.

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";

const NL = 0x0a;
const CR = 0x0d;

function formatOutput(total: number, distinct: number, best: Buffer, bestCount: number): Buffer {
  // "<total>\n<distinct>\n<line> <count>\n" — line bytes emitted verbatim.
  const head = Buffer.from(`${total}\n${distinct}\n`, "ascii");
  const tail = Buffer.from(` ${bestCount}\n`, "ascii");
  return Buffer.concat([head, best, tail]);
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
    while (cap < estLines * 2 && cap < (1 << 22)) cap <<= 1;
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
    // hash: 4-byte chunks, FNV-style multiply, avalanche. Long lines hash
    // three 16-byte windows (head, middle, tail) instead of every byte:
    // equality still runs a full memcmp on a hash+length match, so sampling
    // can only cost probes, never correctness, and it keeps the per-line
    // hash cost flat on the long-line corpora where a full scan dominated.
    let h = (0x811c9dc5 ^ len) >>> 0;
    const end = start + len;
    if (len <= 48) {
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
    } else {
      const mid = start + ((len >> 1) & ~3);
      for (let w = 0; w < 3; w++) {
        const base = w === 0 ? start : w === 1 ? mid : end - 16;
        for (let i = base; i < base + 16; i += 4) {
          h ^= buf.readUInt32LE(i);
          h = Math.imul(h, 0x01000193);
        }
      }
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h >>>= 0;

    const hashes = this.hashes, starts = this.starts, lens = this.lens, counts = this.counts;
    const mask = this.mask;
    let idx = h & mask;
    for (;;) {
      const c = counts[idx];
      if (c === 0) {
        hashes[idx] = h;
        starts[idx] = start;
        lens[idx] = len;
        counts[idx] = 1;
        this.size++;
        if (this.size * 10 > this.cap * 7) this.grow();
        return;
      }
      if (hashes[idx] === h && lens[idx] === len) {
        const s2 = starts[idx];
        if (len === 0 || buf.compare(buf, s2, s2 + len, start, start + len) === 0) {
          counts[idx] = c + 1;
          return;
        }
      }
      idx = (idx + 1) & mask;
    }
  }
}

function solve(buf: Buffer): Buffer {
  const est = Math.max(1024, Math.min(1 << 21, (buf.length / 20) | 0));
  const table = new LineTable(buf, est);

  // One pass: LF ends a line; a CR directly before the LF belongs to the
  // break (CRLF), not the line. The final run with no break is one more
  // line, kept byte-for-byte (a lone trailing CR there is content).
  let total = 0;
  let pos = 0;
  for (;;) {
    const nl = buf.indexOf(NL, pos);
    if (nl === -1) break;
    let e = nl;
    if (e > pos && buf[e - 1] === CR) e--;
    table.add(pos, e - pos);
    total++;
    pos = nl + 1;
  }
  if (pos < buf.length) {
    table.add(pos, buf.length - pos);
    total++;
  }

  // Pick the most repeated line; tie -> smallest in byte order.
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
      // buf.compare(target, tStart, tEnd, sStart, sEnd) compares the source
      // range (s..s+l, the candidate) against the target range (the current
      // best); < 0 means the candidate is smaller in byte order.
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
  // Grader mode: /input/<id>.in -> /output/<id>.out. Outside a container
  // (the kit's process-driver grade-local) the same dirs arrive as
  // MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR; honor them when set so the
  // local grade exercises the identical file-mode path the server runs.
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  let buf: Buffer | undefined;
  let outPath: string | null = null;
  if (existsSync(inputDir)) {
    const names = readdirSync(inputDir).sort();
    const name = names.find((n) => n.endsWith(".in")) ?? names[0];
    if (name) {
      buf = readFileSync(inputDir + "/" + name);
      const id = name.endsWith(".in") ? name.slice(0, -3) : name.replace(/\.[^.]*$/, "");
      mkdirSync(outputDir, { recursive: true });
      outPath = outputDir + "/" + id + ".out";
    }
  }
  // Local fallback (never taken under the grader, where /input is mounted):
  // argv path or stdin in, stdout out.
  if (!buf) {
    const path = process.argv[2] ?? process.env.MAKEFUN_INPUT;
    buf = path ? readFileSync(path) : readFileSync(0);
  }
  const out = solve(buf);
  if (outPath) writeFileSync(outPath, out);
  else process.stdout.write(out);
}

main();
