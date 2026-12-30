import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';

const [, , colorFile, heightFile] = process.argv;
const OUTPUT_FILE = 'explainers/artemis/src/scene/geometry/moon.data.ts';

const COLOR = { width: 1024, height: 512, quality: 30 } as const;
const RELIEF_QUALITY = 30;
const HALF_METRES_PER_KM = 2000;
const SOURCE_ZERO_KM = 10;
const LOWEST_KM = -9;
const HIGHEST_KM = 10.75;
const WHITE = 255;

const LITTLE_ENDIAN = 0x4949;
const DIRECTORY_AT = 4;
const ENTRY_BYTES = 12;
const ENTRY_COUNT_AT = 4;
const ENTRY_VALUE_AT = 8;
const SHORT_TYPE = 3;
const SHORT_BYTES = 2;
const LONG_BYTES = 4;
const TAG = { width: 256, height: 257, bits: 258, compression: 259, strips: 273, lengths: 279 };
const PLAIN = 1;
const DEPTH = 16;

if (!colorFile || !heightFile) {
  throw new Error(
    'usage: node scripts/artemis-moon/build.ts <lroc_color_2k.jpg> <ldem_4_uint.tif>',
  );
}

interface HeightMap {
  readonly width: number;
  readonly height: number;
  readonly samples: Uint16Array;
}

function tagsOf(file: Buffer): Map<number, readonly number[]> {
  if (file.readUInt16LE(0) !== LITTLE_ENDIAN) throw new Error('expected a little-endian TIFF');
  const directory = file.readUInt32LE(DIRECTORY_AT);
  const entries = Array.from({ length: file.readUInt16LE(directory) }, (_, order) => {
    const at = directory + SHORT_BYTES + order * ENTRY_BYTES;
    const short = file.readUInt16LE(at + SHORT_BYTES) === SHORT_TYPE;
    const bytes = short ? SHORT_BYTES : LONG_BYTES;
    const count = file.readUInt32LE(at + ENTRY_COUNT_AT);
    const inPlace = count * bytes <= LONG_BYTES;
    const start = inPlace ? at + ENTRY_VALUE_AT : file.readUInt32LE(at + ENTRY_VALUE_AT);
    const known = Object.values(TAG).includes(file.readUInt16LE(at));
    const values = Array.from({ length: known ? count : 0 }, (_value, index) =>
      short ? file.readUInt16LE(start + index * bytes) : file.readUInt32LE(start + index * bytes),
    );
    return [file.readUInt16LE(at), values] as const;
  });
  return new Map(entries);
}

function readHeights(path: string): HeightMap {
  const file = readFileSync(path);
  const tags = tagsOf(file);
  const valuesOf = (tag: number) => tags.get(tag) ?? [];
  if (valuesOf(TAG.compression)[0] !== PLAIN || valuesOf(TAG.bits)[0] !== DEPTH) {
    throw new Error('expected a plain 16-bit TIFF');
  }
  const lengths = valuesOf(TAG.lengths);
  const bytes = Buffer.concat(
    valuesOf(TAG.strips).map((start, order) => file.subarray(start, start + lengths[order])),
  );
  const [width] = valuesOf(TAG.width);
  const [height] = valuesOf(TAG.height);
  const samples = Uint16Array.from({ length: width * height }, (_, index) =>
    bytes.readUInt16LE(index * SHORT_BYTES),
  );
  return { width, height, samples };
}

function shadeOf(sample: number): number {
  const km = sample / HALF_METRES_PER_KM - SOURCE_ZERO_KM;
  const share = (km - LOWEST_KM) / (HIGHEST_KM - LOWEST_KM);
  return Math.round(Math.min(1, Math.max(0, share)) * WHITE);
}

function greyImage({ width, height, samples }: HeightMap): Buffer {
  const header = Buffer.from(`P5\n${width} ${height}\n${WHITE}\n`, 'ascii');
  return Buffer.concat([header, Buffer.from(Uint8Array.from(samples, shadeOf))]);
}

function webp(input: string, quality: number, options: readonly string[] = []): Buffer {
  const settings = ['-quiet', '-m', '6', '-q', String(quality), ...options];
  const output = `${input}.webp`;
  execFileSync('cwebp', [...settings, input, '-o', output]);
  return readFileSync(output);
}

const workshop = mkdtempSync(join(tmpdir(), 'artemis-moon-'));
const greyFile = join(workshop, 'relief.pgm');
const colorCopy = join(workshop, 'color.jpg');
writeFileSync(greyFile, greyImage(readHeights(heightFile)));
writeFileSync(colorCopy, readFileSync(colorFile));
const size = ['-resize', String(COLOR.width), String(COLOR.height)];
const color = webp(colorCopy, COLOR.quality, size);
const relief = webp(greyFile, RELIEF_QUALITY);
rmSync(workshop, { recursive: true });

const data = {
  color: color.toString('base64'),
  relief: relief.toString('base64'),
  lowestKm: LOWEST_KM,
  highestKm: HIGHEST_KM,
};
const text = `import type { MoonData } from './moonData';\n\nexport const moonData: MoonData = ${JSON.stringify(data)};\n`;
const options = (await resolveConfig(OUTPUT_FILE)) ?? {};
writeFileSync(OUTPUT_FILE, await format(text, { ...options, filepath: OUTPUT_FILE }));
console.log(
  `colour ${color.length} bytes, relief ${relief.length} bytes, module ${text.length} bytes`,
);
