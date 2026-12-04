// news-image-20261204 entry (Node 22, standard library only).
//
// The entry is a single fixed picture, entry.png: a newspaper front
// page summing up Friday 4 December 2026, generated whole by
// Nano Banana 2.1. This program's only job is to place that exact
// file at the grader's output path, byte for byte, after proving
// the file is a complete, well-formed PNG inside the bounty limits
// (at most 1024x1024 pixels, at most 1 MiB).
//
// Nothing here reads the clock, the network or any randomness, so
// two runs write identical bytes:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PNG_SIGNATURE = '89504e470d0a1a0a';
const MAX_BYTES = 1048576;
const MAX_SIDE = 1024;

// CRC-32 (IEEE) table, built once at startup.
const table = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  table[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Walk the chunk list, checking every chunk's length, bounds and
// CRC, and require the file to end exactly on a zero-length IEND.
function assertCompletePng(buf: Buffer): { width: number; height: number } {
  if (buf.length < 33) {
    throw new Error('entry.png is too short to be a PNG');
  }
  if (buf.subarray(0, 8).toString('hex') !== PNG_SIGNATURE) {
    throw new Error('entry.png does not start with the PNG signature');
  }
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') {
    throw new Error('entry.png has no IHDR chunk first');
  }
  // IHDR data is always 13 bytes; the width/height reads below at
  // fixed offsets are only sound when that holds.
  if (buf.readUInt32BE(8) !== 13) {
    throw new Error('entry.png has an IHDR chunk of the wrong length');
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width > MAX_SIDE || height > MAX_SIDE) {
    throw new Error(`entry.png is ${width}x${height}, over ${MAX_SIDE}x${MAX_SIDE}`);
  }

  let pos = 8;
  let closed = false;
  while (pos < buf.length) {
    if (pos + 12 > buf.length) {
      throw new Error('entry.png has a truncated chunk header');
    }
    const len = buf.readUInt32BE(pos);
    const end = pos + 12 + len;
    if (end > buf.length) {
      throw new Error('entry.png has a truncated chunk body');
    }
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const stored = buf.readUInt32BE(end - 4);
    const actual = crc32(buf.subarray(pos + 4, end - 4));
    if (stored !== actual) {
      throw new Error(`entry.png chunk ${type} fails its CRC32`);
    }
    pos = end;
    if (type === 'IEND') {
      if (len !== 0 || pos !== buf.length) {
        throw new Error('entry.png has data after IEND');
      }
      closed = true;
      break;
    }
  }
  if (!closed) {
    throw new Error('entry.png never ends with an IEND chunk');
  }
  return { width, height };
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const source = new URL('./entry.png', import.meta.url);
const buf = readFileSync(source);

if (buf.length > MAX_BYTES) {
  throw new Error(`entry.png is ${buf.length} bytes, over 1 MiB`);
}
const { width, height } = assertCompletePng(buf);

mkdirSync(outDir, { recursive: true });
const dest = join(outDir, 'entry.png');
copyFileSync(source, dest);

// Read the copy back: a silent partial write must fail loudly.
const written = readFileSync(dest);
if (!written.equals(buf)) {
  throw new Error('entry.png copy does not match the source');
}
console.log(`wrote ${dest} (${width}x${height}, ${buf.length} bytes)`);
