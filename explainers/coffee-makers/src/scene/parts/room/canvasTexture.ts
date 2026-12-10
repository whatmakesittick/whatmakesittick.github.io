import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { hash } from '../effects/clock';

export type Painter = (context: CanvasRenderingContext2D, width: number, height: number) => void;
export type StonePaint = readonly [base: string, cloud: string, vein: string];
export type TilePaint = readonly [glaze: string, grout: string, shade: number];
type TileDraw = (left: number, top: number, width: number, height: number, seed: number) => void;

export const SHADOW_PAINT = { inset: 0.24, blur: 0.09, corner: 0.18 } as const;
const STONE = { clouds: 70, cloud: 0.22, cloudAlpha: 0.07, veins: 6 } as const;
const VEIN = { steps: 90, step: 0.012, spread: 0.9, turn: 0.2, width: 1.2, alpha: 0.24 } as const;
const TILE = { rows: 4, columns: 2, grout: 5, bevel: 5, edge: 0.22, blur: 1.2 } as const;
const LIGHTER = '#ffffff';
const DARKER = '#000000';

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

function vein(context: CanvasRenderingContext2D, seed: number, width: number, height: number) {
  let [x, y] = [hash(seed) * width, hash(seed + 1) * height];
  let heading = (hash(seed + 2) - 0.5) * VEIN.spread;
  context.beginPath();
  context.moveTo(x, y);
  for (let at = 0; at < VEIN.steps; at += 1) {
    heading += (hash(seed * 7 + at) - 0.5) * VEIN.turn;
    x += Math.cos(heading) * width * VEIN.step;
    y += Math.sin(heading) * width * VEIN.step;
    context.lineTo(x, y);
  }
  context.globalAlpha = VEIN.alpha * (0.4 + hash(seed + 3));
  context.stroke();
}

export function stonePainter([base, cloud, veinColour]: StonePaint): Painter {
  return (context, width, height) => {
    context.fillStyle = base;
    context.fillRect(0, 0, width, height);
    context.fillStyle = cloud;
    context.filter = `blur(${(width * STONE.cloud) / 4}px)`;
    for (let at = 0; at < STONE.clouds; at += 1) {
      context.globalAlpha = STONE.cloudAlpha * hash(at + 500);
      context.beginPath();
      const radius = width * STONE.cloud * (0.3 + hash(at + 600));
      context.arc(hash(at + 700) * width, hash(at + 800) * height, radius, 0, Math.PI * 2);
      context.fill();
    }
    context.filter = 'none';
    context.strokeStyle = veinColour;
    context.lineWidth = VEIN.width;
    for (let at = 0; at < STONE.veins; at += 1) vein(context, at * 13, width, height);
    context.globalAlpha = 1;
  };
}

function eachTile(width: number, height: number, draw: TileDraw) {
  const [tileWidth, tileHeight] = [width / TILE.columns, height / TILE.rows];
  const inset = TILE.grout / 2;
  for (let row = 0; row < TILE.rows; row += 1) {
    for (let column = -1; column < TILE.columns; column += 1) {
      const left = (column + (row % 2) / 2) * tileWidth + inset;
      const seed = row * TILE.columns + ((column + TILE.columns) % TILE.columns);
      draw(left, row * tileHeight + inset, tileWidth - TILE.grout, tileHeight - TILE.grout, seed);
    }
  }
}

export function tilePainter([glaze, grout, shade]: TilePaint): Painter {
  return (context, width, height) => {
    context.fillStyle = grout;
    context.fillRect(0, 0, width, height);
    context.filter = `blur(${TILE.blur}px)`;
    const band = TILE.bevel;
    eachTile(width, height, (left, top, w, h, seed) => {
      const pool = context.createLinearGradient(left, top, left, top + h);
      pool.addColorStop(0, LIGHTER);
      pool.addColorStop(1, DARKER);
      const coats = [
        [glaze, 1, left, top, w, h],
        [hash(seed + 40) > 0.5 ? LIGHTER : DARKER, hash(seed + 20) * shade, left, top, w, h],
        [pool, shade, left, top, w, h],
        [LIGHTER, TILE.edge, left, top, w, band],
        [LIGHTER, TILE.edge, left, top, band, h],
        [DARKER, TILE.edge, left, top + h - band, w, band],
        [DARKER, TILE.edge, left + w - band, top, band, h],
      ] as const;
      coats.forEach(([fill, alpha, x, y, coatWidth, coatHeight]) => {
        context.fillStyle = fill;
        context.globalAlpha = alpha;
        context.fillRect(x, y, coatWidth, coatHeight);
      });
    });
    context.filter = 'none';
    context.globalAlpha = 1;
  };
}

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
