import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { SEGMENTS } from '../../../model/layout';
import { TAU, hash } from './geometry';

export const PIECE_UV = { inner: [0.5, 0.5], outer: [0.1, 0.35] } as const;
const PIECE_SIZE = [512, 256] as const;
const JOINT_INK = 'rgba(70, 67, 62, 0.85)';

type Painter = (g: CanvasRenderingContext2D) => void;

function concrete(width: number, height: number, draw: Painter, anisotropy = 4): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#f2f1ee';
    g.fillRect(0, 0, width, height);
    for (let i = 0; i < (width * height) / 24; i += 1) {
      const shade = 200 + Math.floor(hash(i * 1.37) * 55);
      g.fillStyle = `rgba(${shade}, ${shade - 2}, ${shade - 6}, 0.35)`;
      g.fillRect(
        hash(i * 2.11) * width,
        hash(i * 3.17) * height,
        1 + hash(i) * 3,
        1 + hash(i * 5.3) * 2,
      );
    }
    draw(g);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

function pocket(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const [x0, y0] = [Math.round(x - w / 2), Math.round(y - h / 2)];
  g.fillStyle = 'rgba(255, 255, 252, 0.9)';
  g.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
  g.fillStyle = 'rgba(96, 92, 86, 0.95)';
  g.fillRect(x0, y0, w, h);
  g.fillStyle = 'rgba(150, 146, 138, 1)';
  g.fillRect(x0 + 3, y0 + 3, w - 3, h - 3);
  g.fillStyle = 'rgba(42, 40, 38, 1)';
  g.beginPath();
  g.arc(x, y, Math.min(w, h) * 0.22, 0, TAU);
  g.fill();
}

function hole(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = 'rgba(255, 255, 252, 0.9)';
  g.beginPath();
  g.arc(x, y, r + 2, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(88, 86, 82, 1)';
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(30, 30, 30, 1)';
  g.beginPath();
  g.arc(x, y, r * 0.45, 0, TAU);
  g.fill();
}

function frame(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = JOINT_INK;
  g.fillRect(x, y, w, 2);
  g.fillRect(x, y + h - 2, w, 2);
  g.fillRect(x, y, 2, h);
  g.fillRect(x + w - 2, y, 2, h);
}

export function pieceTexture(): CanvasTexture {
  const [w, h] = PIECE_SIZE;
  const inner = h * (1 - PIECE_UV.inner[0]);
  const outerTop = h * (1 - PIECE_UV.outer[0] - PIECE_UV.outer[1]);
  const outerHeight = h * PIECE_UV.outer[1];
  return concrete(w, h, (g) => {
    frame(g, 0, 0, w, inner);
    [0.3, 0.7].forEach((v) => [0.045, 0.955].forEach((u) => pocket(g, u * w, v * inner, 18, 26)));
    [0.2, 0.5, 0.8].forEach((u) =>
      [0.08, 0.92].forEach((v) => pocket(g, u * w, v * inner, 24, 16)),
    );
    hole(g, w / 2, inner / 2, 9);
    g.fillStyle = 'rgba(238, 236, 230, 1)';
    g.fillRect(0, inner, w, h - inner);
    frame(g, 0, outerTop, w, outerHeight);
    g.fillStyle = JOINT_INK;
    g.fillRect(0, inner, 2, h - inner);
    g.fillRect(w - 2, inner, 2, h - inner);
  });
}

export function tunnelTexture(): CanvasTexture {
  const [w, h] = [512, 64];
  return concrete(w, h, (g) => {
    g.fillStyle = 'rgba(60, 58, 54, 0.8)';
    g.fillRect(0, 0, w, 1);
    SEGMENTS.forEach(({ azimuthDeg, spanDeg }) => {
      const phi = Math.PI / 2 - ((azimuthDeg + spanDeg / 2) * Math.PI) / 180;
      const u = ((((phi / TAU) % 1) + 1) % 1) * w;
      g.fillRect(u, 0, 1, h);
      const mid = ((((Math.PI / 2 - (azimuthDeg * Math.PI) / 180) / TAU) % 1) + 1) % 1;
      g.fillStyle = 'rgba(80, 78, 74, 0.7)';
      g.fillRect(mid * w - 1, h / 2 - 1, 3, 3);
      [0.25, 0.5, 0.75].forEach((f) => g.fillRect(mid * w + (f - 0.5) * 40, 3, 3, 2));
      g.fillStyle = 'rgba(60, 58, 54, 0.8)';
    });
  });
}
