import { readFileSync, writeFileSync } from 'node:fs';

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const PCM_FORMAT = 1;
const MONO = 1;
const BITS = 16;
const RIFF = 'RIFF';
const WAVE = 'WAVE';
const FORMAT_CHUNK = 'fmt ';
const DATA_CHUNK = 'data';
const CHUNK_HEADER_BYTES = 8;
const FORMAT_BYTES = 16;

export interface Clip {
  sampleRate: number;
  samples: Buffer;
}

function chunkAt(file: Buffer, name: string): { start: number; size: number } {
  let offset = RIFF.length + 4 + WAVE.length;
  while (offset + CHUNK_HEADER_BYTES <= file.length) {
    const id = file.toString('latin1', offset, offset + 4);
    const size = file.readUInt32LE(offset + 4);
    if (id === name) return { start: offset + CHUNK_HEADER_BYTES, size };
    offset += CHUNK_HEADER_BYTES + size + (size % 2);
  }
  throw new Error(`no ${name.trim()} chunk`);
}

export function readClip(path: string): Clip {
  const file = readFileSync(path);
  const format = chunkAt(file, FORMAT_CHUNK);
  const channels = file.readUInt16LE(format.start + 2);
  const bits = file.readUInt16LE(format.start + 14);
  if (file.readUInt16LE(format.start) !== PCM_FORMAT || channels !== MONO || bits !== BITS) {
    throw new Error(`${path}: expected 16 bit mono PCM`);
  }
  const data = chunkAt(file, DATA_CHUNK);
  const end = Math.min(file.length, data.start + data.size);
  return {
    sampleRate: file.readUInt32LE(format.start + 4),
    samples: file.subarray(data.start, end),
  };
}

export function secondsOf({ samples, sampleRate }: Clip): number {
  return samples.length / BYTES_PER_SAMPLE / sampleRate;
}

export function silence(seconds: number, sampleRate: number): Buffer {
  return Buffer.alloc(Math.round(seconds * sampleRate) * BYTES_PER_SAMPLE);
}

export function writeClip(path: string, { samples, sampleRate }: Clip): void {
  const header = Buffer.alloc(HEADER_BYTES);
  header.write(RIFF, 0, 'latin1');
  header.writeUInt32LE(HEADER_BYTES - CHUNK_HEADER_BYTES + samples.length, 4);
  header.write(WAVE, 8, 'latin1');
  header.write(FORMAT_CHUNK, 12, 'latin1');
  header.writeUInt32LE(FORMAT_BYTES, 16);
  header.writeUInt16LE(PCM_FORMAT, 20);
  header.writeUInt16LE(MONO, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * BYTES_PER_SAMPLE, 28);
  header.writeUInt16LE(BYTES_PER_SAMPLE, 32);
  header.writeUInt16LE(BITS, 34);
  header.write(DATA_CHUNK, 36, 'latin1');
  header.writeUInt32LE(samples.length, 40);
  writeFileSync(path, Buffer.concat([header, samples]));
}
