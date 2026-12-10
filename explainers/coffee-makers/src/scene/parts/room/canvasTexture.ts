import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { hash } from '../effects/clock';

export type Painter = (context: CanvasRenderingContext2D, size: number) => void;

export function paintedTexture(size: number, paint: Painter, repeat: readonly [number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) paint(context, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(...repeat);
  return texture;
}

const STONE = { base: 236, speckles: 2600, speckleSpread: 34, veins: 7, veinAlpha: 0.08 } as const;
const TILE = { rows: 2, columns: 4, grout: 3, base: 246, groutShade: 196, glaze: 10 } as const;

function grey(level: number, alpha = 1): string {
  const value = Math.round(level);
  return `rgba(${value},${value},${value},${alpha})`;
}

export const paintStone: Painter = (context, size) => {
  context.fillStyle = grey(STONE.base);
  context.fillRect(0, 0, size, size);
  for (let index = 0; index < STONE.speckles; index += 1) {
    const shade = STONE.base - STONE.speckleSpread + hash(index * 3) * STONE.speckleSpread * 1.4;
    context.fillStyle = grey(shade);
    context.fillRect(hash(index * 3 + 1) * size, hash(index * 3 + 2) * size, 1.5, 1.5);
  }
  context.lineWidth = 2;
  for (let vein = 0; vein < STONE.veins; vein += 1) {
    context.strokeStyle = grey(140, STONE.veinAlpha);
    context.beginPath();
    let x = hash(vein + 100) * size;
    let y = 0;
    context.moveTo(x, y);
    while (y < size) {
      y += size / 12;
      x += (hash(vein * 31 + y) - 0.5) * size * 0.12;
      context.lineTo(x, y);
    }
    context.stroke();
  }
};

export const paintTiles: Painter = (context, size) => {
  const tileWidth = size / TILE.columns;
  const tileHeight = size / TILE.rows;
  context.fillStyle = grey(TILE.groutShade);
  context.fillRect(0, 0, size, size);
  for (let row = 0; row < TILE.rows; row += 1) {
    for (let column = 0; column < TILE.columns; column += 1) {
      const glaze = TILE.base - hash(row * 7 + column) * TILE.glaze;
      context.fillStyle = grey(glaze);
      context.fillRect(
        column * tileWidth + TILE.grout / 2,
        row * tileHeight + TILE.grout / 2,
        tileWidth - TILE.grout,
        tileHeight - TILE.grout,
      );
    }
  }
};
