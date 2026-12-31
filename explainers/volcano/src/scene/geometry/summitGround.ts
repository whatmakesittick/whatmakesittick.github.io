import { clamp, lerp, smoothstep } from '@core/math';
import { webpOf } from '@core/moon/moonData';
import { VENTS } from '../../model/layout';
import { heightOfElevation, toMetres } from '../../model/scale';

export interface SummitBox {
  readonly westM: number;
  readonly eastM: number;
  readonly northM: number;
  readonly southM: number;
}

export interface SummitData {
  readonly box: SummitBox;
  readonly lowestM: number;
  readonly highestM: number;
  readonly levels: number;
  readonly heights: string;
  readonly colours: string;
}

export type SummitSmall = Omit<SummitData, 'levels' | 'colours'>;

export type GroundAt = (x: number, z: number) => number;

export interface SummitGround {
  readonly box: SummitBox;
  readonly columns: number;
  readonly rows: number;
  readonly heights: Float32Array;
  readonly colours: ImageBitmap | null;
  readonly groundAt: GroundAt;
}

export interface HeightPixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface PictureReader {
  heights(webp: Blob): Promise<HeightPixels>;
  colours(webp: Blob): Promise<ImageBitmap>;
}

type Grid = Pick<SummitGround, 'box' | 'columns' | 'rows' | 'heights'>;

const RED = 256;
const CHANNELS = 4;
const HIGHEST_BYTE = 255;
const VENT_REACH = { from: 0.4, to: 2 } as const;

function sampler({ box, columns, rows, heights }: Grid): GroundAt {
  const { westM, eastM, northM, southM } = box;
  return (x, z) => {
    const across = ((toMetres(x) + westM) / (westM + eastM)) * columns - 0.5;
    const down = ((toMetres(z) + northM) / (northM + southM)) * rows - 0.5;
    const [column, row] = [clamp(across, 0, columns - 1), clamp(down, 0, rows - 1)];
    const [west, north] = [Math.floor(column), Math.floor(row)];
    const [east, south] = [Math.min(columns - 1, west + 1), Math.min(rows - 1, north + 1)];
    const at = (rowOf: number): number =>
      lerp(heights[rowOf * columns + west], heights[rowOf * columns + east], column - west);
    return lerp(at(north), at(south), row - north);
  };
}

function settledAtVents(groundAt: GroundAt): GroundAt {
  return (x, z) =>
    Object.values(VENTS).reduce(
      (height, [ventX, ventY, ventZ]) => {
        const away = Math.hypot(x - ventX, z - ventZ);
        return lerp(ventY, height, smoothstep(away, VENT_REACH.from, VENT_REACH.to));
      },
      groundAt(x, z),
    );
}

function undoReadingNoise(steps: Int32Array, columns: number): void {
  for (let index = 1; index < steps.length; index += 1) {
    const before = [index % columns === 0 ? -1 : index - 1, index - columns];
    const jumps = before.filter((near) => near >= 0).map((near) => steps[index] - steps[near]);
    const jump = jumps.reduce((least, next) => (Math.abs(next) < Math.abs(least) ? next : least));
    if (Math.abs(jump) > RED / 2) steps[index] -= Math.sign(jump) * RED;
  }
}

function isNoisy(data: Uint8ClampedArray): boolean {
  return data.some((value, index) => index % CHANNELS === 2 && value !== 0);
}

export function fineGround(
  { box, lowestM, highestM, levels }: Omit<SummitData, 'heights' | 'colours'>,
  { width, height, data }: HeightPixels,
  colours: ImageBitmap | null,
): SummitGround {
  const steps = Int32Array.from(
    { length: width * height },
    (_, index) => RED * data[index * CHANNELS] + data[index * CHANNELS + 1],
  );
  if (isNoisy(data)) undoReadingNoise(steps, width);
  const heights = Float32Array.from(steps, (step) =>
    heightOfElevation(lerp(lowestM, highestM, step / (levels - 1))),
  );
  const grid = { box, columns: width, rows: height, heights };
  return { ...grid, colours, groundAt: sampler(grid) };
}

export function coarseGround({
  box,
  lowestM,
  highestM,
  heights: base64,
}: SummitSmall): SummitGround {
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  const side = Math.round(Math.sqrt(bytes.length));
  if (side * side !== bytes.length) throw new Error('The small summit grid is not square');
  const heights = Float32Array.from(bytes, (byte) =>
    heightOfElevation(lerp(lowestM, highestM, byte / HIGHEST_BYTE)),
  );
  const grid = { box, columns: side, rows: side, heights };
  return { ...grid, colours: null, groundAt: settledAtVents(sampler(grid)) };
}

const BROWSER_READER: PictureReader = {
  async heights(webp) {
    const picture = await createImageBitmap(webp, { colorSpaceConversion: 'none' });
    const { width, height } = picture;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('No canvas to read the summit heights with');
    context.drawImage(picture, 0, 0);
    picture.close();
    return context.getImageData(0, 0, width, height);
  },
  colours: (webp) => createImageBitmap(webp),
};

async function importSummit(): Promise<SummitData> {
  const { SUMMIT } = await import('./summit.data');
  return SUMMIT;
}

export async function loadSummit(
  load: () => Promise<SummitData> = importSummit,
  reader: PictureReader = BROWSER_READER,
): Promise<SummitGround> {
  const { heights, colours, ...scale } = await load();
  const [pixels, picture] = await Promise.all([
    reader.heights(webpOf(heights)),
    reader.colours(webpOf(colours)),
  ]);
  return fineGround(scale, pixels, picture);
}
