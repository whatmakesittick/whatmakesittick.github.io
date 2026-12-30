import { CanvasTexture, LinearMipmapLinearFilter, Vector3 } from 'three';
import type { Texture } from 'three';
import { lerp, toRadians } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { penFor } from './pen';
import type { Pen } from './pen';

type Draw = (pen: Pen) => void;

export interface Flame {
  readonly angle: number;
  readonly wide: number;
  readonly high: number;
  readonly draw: Draw;
}

export const FLAME_CELL = 384;
const SEED = 27;

function around(random: Random, middle: number, reach: number): number {
  return middle + (random() + random() - 1) * reach;
}

function times(count: number, draw: (index: number) => void): void {
  for (let index = 0; index < count; index += 1) draw(index);
}

function hedge({ random, strand }: Pen): void {
  times(260, () => {
    const x = around(random, 0, 0.92);
    const crest = (0.55 + 0.4 * Math.sin(x * 5 + 1) * Math.cos(x * 11)) * (1 - x * x * 0.55);
    const top = crest * (0.45 + 0.55 * random());
    const lean = around(random, 0.05, 0.1);
    strand(0.88, x, 0, x + lean * 0.2, top * 0.6, x + lean, top);
  });
  times(70, () => {
    const x = around(random, 0, 0.8);
    const reach = 0.08 + 0.16 * random();
    const top = 0.25 + 0.5 * random() * (1 - x * x);
    strand(1.1, x - reach, 0.02, x, top * 2, x + reach, 0.02);
  });
}

function loop({ random, strand }: Pen): void {
  times(230, () => {
    const spread = around(random, 0, 1.15);
    const [left, right] = [-0.6 + spread * 0.15, 0.48 - spread * 0.12];
    const top = 1.66 - spread * 0.26 + around(random, 0, 0.08);
    strand(0.55, left, 0, lerp(left, right, 0.42), top, right, 0);
  });
  times(60, () => {
    const spread = around(random, 0, 1);
    strand(0.88, 0.5 + spread * 0.1, 0, 0.72, 0.4 + spread * 0.15, 0.86 + spread * 0.08, 0);
  });
  times(80, () => {
    const x = around(random, -0.62, 0.16);
    strand(0.96, x, 0, x + 0.02, 0.15, x + around(random, 0.03, 0.1), 0.12 + 0.3 * random());
  });
}

function cloud({ random, strand }: Pen): void {
  times(210, () => {
    const x = around(random, 0, 0.66);
    const y = around(random, 0.66 + 0.1 * Math.sin(x * 6), 0.17 * (1 - x * x));
    const reach = 0.08 + 0.2 * random();
    strand(1.1, x - reach, y, x, y + around(random, 0.05, 0.08), x + reach, y - 0.03);
  });
  times(34, () => {
    const x = around(random, 0.1, 0.5);
    strand(0.28, x, 0.6, x + 0.05, 0.3, x + around(random, 0.02, 0.12), 0);
  });
}

function pillar({ random, strand }: Pen): void {
  times(240, () => {
    const spread = around(random, 0, 1);
    const top = 0.6 + 0.36 * random();
    const swing = 0.22 * Math.sin(spread * 5);
    strand(
      1.1,
      spread * 0.22,
      0,
      -0.1 - spread * 0.2 + swing,
      top * 0.55,
      0.12 + spread * 0.62,
      top,
    );
  });
}

function surge({ random, strand }: Pen): void {
  times(170, () => {
    const spread = around(random, 0, 1);
    const far = random();
    strand(
      1.1,
      -0.5 + spread * 0.12,
      0,
      -0.35,
      0.7 * far,
      lerp(-0.4, 0.62, far) + spread * 0.12,
      far * 0.9,
    );
  });
}

function arcs({ random, strand }: Pen): void {
  times(190, () => {
    const middle = around(random, 0, 0.55);
    const reach = 0.12 + 0.28 * random();
    const top = (0.4 + 1.2 * random()) * (1 - middle * middle);
    strand(0.96, middle - reach, 0, middle + 0.06, top, middle + reach, 0);
  });
}

export const FLAMES: readonly Flame[] = [
  { angle: 43, wide: 0.13, high: 0.143, draw: loop },
  { angle: 91, wide: 0.1, high: 0.06, draw: hedge },
  { angle: 329, wide: 0.07, high: 0.13, draw: pillar },
  { angle: 146, wide: 0.1, high: 0.143, draw: cloud },
  { angle: 287, wide: 0.06, high: 0.055, draw: arcs },
  { angle: 309, wide: 0.05, high: 0.07, draw: surge },
];

export const FLAME_SHAPES = FLAMES.map(
  ({ angle, wide, high }) => new Vector3(toRadians(angle), wide, high),
);

export function* flameTexture(): Steps<Texture> {
  const canvas = document.createElement('canvas');
  canvas.width = FLAME_CELL * FLAMES.length;
  canvas.height = FLAME_CELL;
  const context = canvas.getContext('2d');
  if (context) {
    const random = seededRandom(SEED);
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = 'lighter';
    for (const [index, { draw }] of FLAMES.entries()) {
      draw(penFor(context, random, index, FLAME_CELL));
      yield;
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}
