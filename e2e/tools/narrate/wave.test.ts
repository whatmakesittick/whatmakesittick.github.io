import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readClip, secondsOf, silence, writeClip } from './wave.ts';

const RATE = 24_000;
const folder = mkdtempSync(join(tmpdir(), 'wave-'));

afterAll(() => rmSync(folder, { recursive: true }));

describe('wave clips', () => {
  it('reads back what it wrote', () => {
    const samples = Buffer.from(Int16Array.from([0, 1200, -1200, 32_000]).buffer);
    const file = join(folder, 'clip.wav');
    writeClip(file, { sampleRate: RATE, samples });
    const clip = readClip(file);
    expect(clip.sampleRate).toBe(RATE);
    expect(clip.samples.equals(samples)).toBe(true);
  });

  it('measures a clip in seconds', () => {
    expect(secondsOf({ sampleRate: RATE, samples: silence(1.5, RATE) })).toBe(1.5);
  });

  it('refuses audio that is not 16 bit mono', () => {
    const file = join(folder, 'stereo.wav');
    writeClip(file, { sampleRate: RATE, samples: silence(0.01, RATE) });
    const bytes = Buffer.from(silence(0.01, RATE));
    const stereo = Buffer.concat([Buffer.alloc(44), bytes]);
    stereo.write('RIFF', 0, 'latin1');
    stereo.write('WAVEfmt ', 8, 'latin1');
    stereo.writeUInt32LE(16, 16);
    stereo.writeUInt16LE(1, 20);
    stereo.writeUInt16LE(2, 22);
    stereo.writeUInt16LE(16, 34);
    stereo.write('data', 36, 'latin1');
    stereo.writeUInt32LE(bytes.length, 40);
    writeFileSync(file, stereo);
    expect(() => readClip(file)).toThrow('16 bit mono');
  });
});
