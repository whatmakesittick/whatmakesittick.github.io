import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { hash } from '../effects/clock';

export type Painter = (context: CanvasRenderingContext2D, width: number, height: number) => void;

export interface StonePaint {
  readonly base: string;
  readonly cloud: string;
  readonly vein: string;
  readonly grain: string;
}

export interface TilePaint {
  readonly glaze: string;
  readonly grout: string;
  readonly shade: number;
}

export function paintedTexture(
  size: number | readonly [number, number],
  paint: Painter,
  repeat: readonly [number, number],
  colour = true,
) {
  const [width, height] = typeof size === 'number' ? [size, size] : size;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) paint(context, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(...repeat);
  return texture;
}

const STONE = { clouds: 70, cloudSize: 0.22, cloudAlpha: 0.07, grains: 9000, veins: 9 } as const;
const VEIN = {
  steps: 40,
  step: 0.012,
  spread: 1.4,
  turn: 0.7,
  glow: 9,
  glowAlpha: 0.08,
  core: 0.9,
  coreAlpha: 0.22,
} as const;
const TILE = { rows: 4, columns: 2, grout: 5, bevel: 7, tilt: 7, blur: 1.5 } as const;
export const SHADOW_PAINT = { inset: 0.24, blur: 0.09, corner: 0.18 } as const;
const LIGHTER = '#ffffff';
const DARKER = '#000000';
const FLAT_NORMAL = 128;
const NORMAL_Z = 255;
const BEVEL_TILT = 70;

function veinPath(context: CanvasRenderingContext2D, seed: number, width: number, height: number) {
  let x = hash(seed) * width;
  let y = hash(seed + 1) * height;
  let heading = (hash(seed + 2) - 0.5) * VEIN.spread;
  const step = width * VEIN.step;
  context.beginPath();
  context.moveTo(x, y);
  for (let at = 0; at < VEIN.steps; at += 1) {
    heading += (hash(seed * 7 + at) - 0.5) * VEIN.turn;
    const midX = x + Math.cos(heading) * step;
    const midY = y + Math.sin(heading) * step;
    x = midX + Math.cos(heading) * step;
    y = midY + Math.sin(heading) * step;
    context.quadraticCurveTo(midX, midY, x, y);
  }
}

function strokeVein(context: CanvasRenderingContext2D, seed: number, w: number, h: number) {
  context.globalAlpha = VEIN.glowAlpha;
  context.lineWidth = VEIN.glow;
  context.filter = `blur(${VEIN.glow / 2}px)`;
  veinPath(context, seed, w, h);
  context.stroke();
  context.filter = 'none';
  context.globalAlpha = VEIN.coreAlpha * (0.4 + hash(seed + 3));
  context.lineWidth = VEIN.core;
  veinPath(context, seed, w, h);
  context.stroke();
}

export function stonePainter(paint: StonePaint): Painter {
  return (context, width, height) => {
    context.fillStyle = paint.base;
    context.fillRect(0, 0, width, height);
    context.fillStyle = paint.cloud;
    context.filter = `blur(${width * STONE.cloudSize * 0.25}px)`;
    for (let cloud = 0; cloud < STONE.clouds; cloud += 1) {
      context.globalAlpha = STONE.cloudAlpha * hash(cloud + 500);
      const radius = width * STONE.cloudSize * (0.3 + hash(cloud + 600));
      context.beginPath();
      context.arc(hash(cloud + 700) * width, hash(cloud + 800) * height, radius, 0, Math.PI * 2);
      context.fill();
    }
    context.filter = 'none';
    context.strokeStyle = paint.vein;
    for (let vein = 0; vein < STONE.veins; vein += 1) strokeVein(context, vein * 13, width, height);
    context.fillStyle = paint.grain;
    for (let grain = 0; grain < STONE.grains; grain += 1) {
      context.globalAlpha = hash(grain * 3) * 0.5;
      context.fillRect(hash(grain * 3 + 1) * width, hash(grain * 3 + 2) * height, 1, 1);
    }
    context.globalAlpha = 1;
  };
}

function eachTile(
  width: number,
  height: number,
  draw: (x: number, y: number, w: number, h: number, seed: number) => void,
) {
  const tileWidth = width / TILE.columns;
  const tileHeight = height / TILE.rows;
  for (let row = 0; row < TILE.rows; row += 1) {
    const offset = (row % 2) * (tileWidth / 2);
    for (let column = -1; column < TILE.columns; column += 1) {
      const seed = row * TILE.columns + ((column + TILE.columns) % TILE.columns);
      draw(column * tileWidth + offset, row * tileHeight, tileWidth, tileHeight, seed);
    }
  }
}

export function tilePainter(paint: TilePaint): Painter {
  return (context, width, height) => {
    context.fillStyle = paint.grout;
    context.fillRect(0, 0, width, height);
    eachTile(width, height, (x, y, w, h, seed) => {
      const left = x + TILE.grout / 2;
      const top = y + TILE.grout / 2;
      const size = [w - TILE.grout, h - TILE.grout] as const;
      context.globalAlpha = 1;
      context.fillStyle = paint.glaze;
      context.fillRect(left, top, ...size);
      context.fillStyle = hash(seed + 40) > 0.5 ? LIGHTER : DARKER;
      context.globalAlpha = hash(seed + 20) * paint.shade;
      context.fillRect(left, top, ...size);
      const pool = context.createLinearGradient(left, top, left, top + size[1]);
      pool.addColorStop(0, LIGHTER);
      pool.addColorStop(1, DARKER);
      context.fillStyle = pool;
      context.globalAlpha = paint.shade;
      context.fillRect(left, top, ...size);
    });
    context.globalAlpha = 1;
  };
}

function normal(x: number, y: number): string {
  return `rgb(${FLAT_NORMAL + x},${FLAT_NORMAL + y},${NORMAL_Z})`;
}

export const paintTileNormals: Painter = (context, width, height) => {
  context.fillStyle = normal(0, 0);
  context.fillRect(0, 0, width, height);
  context.filter = `blur(${TILE.blur}px)`;
  eachTile(width, height, (x, y, w, h, seed) => {
    const left = x + TILE.grout / 2;
    const top = y + TILE.grout / 2;
    const right = x + w - TILE.grout / 2;
    const bottom = y + h - TILE.grout / 2;
    const band = TILE.bevel;
    context.fillStyle = normal(-BEVEL_TILT, 0);
    context.fillRect(left, top, band, bottom - top);
    context.fillStyle = normal(BEVEL_TILT, 0);
    context.fillRect(right - band, top, band, bottom - top);
    context.fillStyle = normal(0, BEVEL_TILT);
    context.fillRect(left, top, right - left, band);
    context.fillStyle = normal(0, -BEVEL_TILT);
    context.fillRect(left, bottom - band, right - left, band);
    const tiltX = Math.round((hash(seed + 60) - 0.5) * 2 * TILE.tilt);
    const tiltY = Math.round((hash(seed + 70) - 0.5) * 2 * TILE.tilt);
    context.fillStyle = normal(tiltX, tiltY);
    context.fillRect(left + band, top + band, right - left - 2 * band, bottom - top - 2 * band);
  });
  context.filter = 'none';
};

export const paintShadow: Painter = (context, size) => {
  const inset = size * SHADOW_PAINT.inset;
  context.fillStyle = DARKER;
  context.fillRect(0, 0, size, size);
  context.filter = `blur(${size * SHADOW_PAINT.blur}px)`;
  context.fillStyle = LIGHTER;
  context.beginPath();
  context.roundRect(inset, inset, size - 2 * inset, size - 2 * inset, size * SHADOW_PAINT.corner);
  context.fill();
  context.filter = 'none';
};
