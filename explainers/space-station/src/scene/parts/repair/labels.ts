import { CanvasTexture, PlaneGeometry, SRGBColorSpace } from 'three';
import type { BufferGeometry } from 'three';

const LABELS = [
  'PUMP MODULE',
  'M1',
  'M2',
  'M3',
  'M4',
  '4',
  '6630',
  '0510',
  'P1-0427',
  'WIF 05',
  'PITCH',
  'ROLL',
  'YAW',
  'J1',
  'J2',
  'J3',
  'J4',
  'J5',
  'CAUTION',
  'STOW',
] as const;

export type LabelText = (typeof LABELS)[number];

const CELL = { width: 256, height: 64, columns: 2 } as const;
const ROWS = Math.ceil(LABELS.length / CELL.columns);
const STYLE = { font: 600, inset: 5, paper: '#d8d3c4', ink: '#1b1c1e', fill: 0.86, tall: 46 };

export function paintLabels(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL.width * CELL.columns;
  canvas.height = CELL.height * ROWS;
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.fillStyle = STYLE.paper;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = STYLE.ink;
    pen.strokeStyle = STYLE.ink;
    pen.lineWidth = 3;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = `${STYLE.font} ${STYLE.tall}px Arial, sans-serif`;
    LABELS.forEach((text, i) => {
      const x = (i % CELL.columns) * CELL.width;
      const y = Math.floor(i / CELL.columns) * CELL.height;
      const { inset } = STYLE;
      pen.strokeRect(x + inset, y + inset, CELL.width - 2 * inset, CELL.height - 2 * inset);
      pen.fillText(text, x + CELL.width / 2, y + CELL.height / 2 + 2, CELL.width * STYLE.fill);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function labelGeometry(text: LabelText, width: number, height: number): BufferGeometry {
  const slot = LABELS.indexOf(text);
  const column = slot % CELL.columns;
  const row = Math.floor(slot / CELL.columns);
  const geometry = new PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1)
    uv.setXY(i, (column + uv.getX(i)) / CELL.columns, 1 - (row + 1 - uv.getY(i)) / ROWS);
  return geometry;
}
