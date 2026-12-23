import { CanvasTexture, Mesh, PlaneGeometry, SRGBColorSpace } from 'three';
import { seededRandom } from '@core/random';
import { materialOf } from '../context';
import type { PartContext } from '../context';
import type { Plan2 } from './geography';

export interface DeckSpec {
  readonly min: Plan2;
  readonly max: Plan2;
  readonly pads: readonly Plan2[];
}

export const PAD = { fato: 11, tlof: 7.6, aim: 2.2 } as const;
const PX_PER_M = 22;
const MAX_PX = 2048;
const SEAM_M = 3;
const GRIME = 420;
const KEEP_OUT_INSET_M = 8.2;
const COLORS = {
  deck: '#9199a0',
  seam: 'rgba(60,66,72,0.35)',
  white: '#f2f2ee',
  yellow: '#f0c534',
  black: '#1d1f22',
  blue: '#2c6bb5',
  red: '#c8312b',
} as const;

function pow2(value: number): number {
  return Math.min(MAX_PX, 2 ** Math.ceil(Math.log2(value)));
}

function ring(
  pen: CanvasRenderingContext2D,
  [x, z]: Plan2,
  radius: number,
  width: number,
  color: string,
): void {
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.beginPath();
  pen.arc(x, z, radius, 0, Math.PI * 2);
  pen.stroke();
}

function arrow(
  pen: CanvasRenderingContext2D,
  x: number,
  z: number,
  length: number,
  width: number,
): void {
  pen.fillStyle = COLORS.white;
  pen.beginPath();
  pen.moveTo(x, z - width / 2);
  pen.lineTo(x + length * 0.65, z - width / 2);
  pen.lineTo(x + length * 0.65, z - width * 1.3);
  pen.lineTo(x + length, z);
  pen.lineTo(x + length * 0.65, z + width * 1.3);
  pen.lineTo(x + length * 0.65, z + width / 2);
  pen.lineTo(x, z + width / 2);
  pen.fill();
}

function paintPad(pen: CanvasRenderingContext2D, centre: Plan2): void {
  const [x, z] = centre;
  ring(pen, centre, PAD.fato, 0.3, COLORS.white);
  ring(pen, centre, PAD.tlof, 1.0, COLORS.black);
  ring(pen, centre, PAD.tlof, 0.62, COLORS.yellow);
  pen.fillStyle = COLORS.blue;
  pen.beginPath();
  pen.ellipse(x, z, PAD.aim * 1.5, PAD.aim, 0, 0, Math.PI * 2);
  pen.fill();
  arrow(pen, x - 1.8, z, 3.6, 0.5);
  arrow(pen, x - PAD.fato + 0.8, z, 2.6, 0.35);
  arrow(pen, x + PAD.tlof + 0.8, z, 2.6, 0.35);
  pen.strokeStyle = COLORS.white;
  pen.lineWidth = 0.25;
  for (const side of [-1, 1]) {
    pen.beginPath();
    pen.moveTo(x - 3, z + side * 4.2);
    pen.lineTo(x + 3, z + side * 4.2);
    pen.stroke();
  }
  pen.fillStyle = 'rgba(210,214,216,0.9)';
  pen.fillRect(x + 2.4, z + 2.2, 1.4, 1.1);
  pen.strokeStyle = COLORS.black;
  pen.lineWidth = 0.06;
  pen.strokeRect(x + 2.4, z + 2.2, 1.4, 1.1);
}

function paintKeepOut(pen: CanvasRenderingContext2D, [x, z]: Plan2): void {
  pen.save();
  pen.beginPath();
  pen.rect(x, z, 6, 2.6);
  pen.clip();
  pen.fillStyle = COLORS.white;
  pen.fillRect(x, z, 6, 2.6);
  pen.fillStyle = COLORS.red;
  for (let i = -3; i < 10; i += 1) {
    pen.beginPath();
    pen.moveTo(x + i * 0.8, z);
    pen.lineTo(x + i * 0.8 + 0.4, z);
    pen.lineTo(x + i * 0.8 + 3, z + 2.6);
    pen.lineTo(x + i * 0.8 + 2.6, z + 2.6);
    pen.fill();
  }
  pen.restore();
}

function paintDeck(spec: DeckSpec, software: boolean): HTMLCanvasElement {
  const [w, d] = [spec.max[0] - spec.min[0], spec.max[1] - spec.min[1]];
  const canvas = document.createElement('canvas');
  canvas.width = pow2(w * PX_PER_M);
  canvas.height = pow2(d * PX_PER_M);
  const pen = canvas.getContext('2d', { willReadFrequently: software });
  if (!pen) return canvas;
  pen.setTransform(
    canvas.width / w,
    0,
    0,
    canvas.height / d,
    (-spec.min[0] * canvas.width) / w,
    (-spec.min[1] * canvas.height) / d,
  );
  pen.fillStyle = COLORS.deck;
  pen.fillRect(spec.min[0], spec.min[1], w, d);
  const random = seededRandom(w * 31 + d);
  for (let i = 0; i < GRIME; i += 1) {
    const shade = random() < 0.5 ? '40,44,48' : '230,232,234';
    pen.fillStyle = `rgba(${shade},${0.025 + random() * 0.05})`;
    pen.beginPath();
    pen.arc(
      spec.min[0] + random() * w,
      spec.min[1] + random() * d,
      0.4 + random() * 3,
      0,
      Math.PI * 2,
    );
    pen.fill();
  }
  pen.strokeStyle = COLORS.seam;
  pen.lineWidth = 0.05;
  for (let x = spec.min[0]; x < spec.max[0]; x += SEAM_M) pen.strokeRect(x, spec.min[1], SEAM_M, d);
  for (let z = spec.min[1]; z < spec.max[1]; z += SEAM_M) pen.strokeRect(spec.min[0], z, w, SEAM_M);
  pen.strokeStyle = COLORS.white;
  pen.lineWidth = 0.18;
  pen.strokeRect(spec.min[0] + 1.4, spec.min[1] + 1.4, w - 2.8, d - 2.8);
  spec.pads.forEach((pad) => paintPad(pen, pad));
  paintKeepOut(pen, [spec.max[0] - KEEP_OUT_INSET_M, spec.min[1] + 2.2]);
  return canvas;
}

export function deckMesh(context: PartContext, spec: DeckSpec, height: number): Mesh {
  const map = context.tracker.track(new CanvasTexture(paintDeck(spec, context.software)));
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const [w, d] = [spec.max[0] - spec.min[0], spec.max[1] - spec.min[1]];
  const geometry = context.tracker.track(new PlaneGeometry(w, d));
  geometry.rotateX(-Math.PI / 2);
  const material = materialOf(context, 'vertiport', { map, roughness: 0.42, metalness: 0.05 });
  const mesh = new Mesh(geometry, material);
  mesh.position.set((spec.min[0] + spec.max[0]) / 2, height, (spec.min[1] + spec.max[1]) / 2);
  mesh.name = 'deck';
  return mesh;
}
