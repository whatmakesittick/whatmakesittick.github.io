import type { CanvasTexture } from 'three';
import { SEGMENTS } from '../../../model/layout';
import { TAU, canvasTexture, rect, speckle } from './geometry';

export const PIECE_UV = { inner: [0.5, 0.5], outer: [0.1, 0.35] } as const;
const INK = 'rgba(70,67,62,.85)';
type G = CanvasRenderingContext2D;

function concrete(w: number, h: number, draw: (g: G) => void): CanvasTexture {
  const texture = canvasTexture(w, h, (g) => {
    rect(g, '#f2f1ee', 0, 0, w, h);
    speckle(g, [w, h, 3, 2], (w * h) / 24, [200, 55, 0.35, 2]);
    draw(g);
  });
  texture.anisotropy = 4;
  return texture;
}

function disc(g: G, style: string, x: number, y: number, r: number) {
  g.fillStyle = style;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

function pocket(g: G, x: number, y: number, w: number, h: number) {
  const [x0, y0] = [Math.round(x - w / 2), Math.round(y - h / 2)];
  rect(g, 'rgba(255,255,252,.9)', x0 - 2, y0 - 2, w + 4, h + 4);
  rect(g, 'rgba(96,92,86,.95)', x0, y0, w, h);
  rect(g, '#96928a', x0 + 3, y0 + 3, w - 3, h - 3);
  disc(g, '#2a2826', x, y, Math.min(w, h) * 0.22);
}

function frame(g: G, x: number, y: number, w: number, h: number) {
  [
    [x, y, w, 2],
    [x, y + h - 2, w, 2],
    [x, y, 2, h],
    [x + w - 2, y, 2, h],
  ].forEach((r) => rect(g, INK, ...r));
}

export function pieceTexture(): CanvasTexture {
  const [w, h] = [512, 256];
  const inner = h * (1 - PIECE_UV.inner[0]);
  return concrete(w, h, (g) => {
    frame(g, 0, 0, w, inner);
    [0.3, 0.7].forEach((v) => [0.045, 0.955].forEach((u) => pocket(g, u * w, v * inner, 18, 26)));
    [0.2, 0.5, 0.8].forEach((u) =>
      [0.08, 0.92].forEach((v) => pocket(g, u * w, v * inner, 24, 16)),
    );
    disc(g, 'rgba(255,255,252,.9)', w / 2, inner / 2, 11);
    disc(g, '#585652', w / 2, inner / 2, 9);
    disc(g, '#1e1e1e', w / 2, inner / 2, 4);
    rect(g, '#eeece6', 0, inner, w, h - inner);
    frame(g, 0, h * (1 - PIECE_UV.outer[0] - PIECE_UV.outer[1]), w, h * PIECE_UV.outer[1]);
    frame(g, 0, inner, w, h);
  });
}

export function tunnelTexture(): CanvasTexture {
  const [w, h] = [512, 64];
  const u = (deg: number) => ((((0.25 - deg / 360) % 1) + 1) % 1) * w;
  return concrete(w, h, (g) => {
    rect(g, INK, 0, 0, w, 1);
    SEGMENTS.forEach(({ azimuthDeg, spanDeg }) => {
      rect(g, INK, u(azimuthDeg + spanDeg / 2), 0, 1, h);
      const mid = u(azimuthDeg);
      rect(g, 'rgba(80,78,74,.7)', mid - 1, h / 2 - 1, 3, 3);
      [-10, 0, 10].forEach((dx) => rect(g, 'rgba(80,78,74,.7)', mid + dx, 3, 3, 2));
    });
  });
}

export function groutTexture(points: readonly number[]): CanvasTexture {
  return canvasTexture(256, 64, (g) => {
    rect(g, '#d9d6cf', 0, 0, 256, 64);
    speckle(g, [256, 64, 11, 2], 400, [150, 90, 0.4, 4]);
    points.forEach((deg) =>
      rect(g, 'rgba(255,255,250,.55)', (((90 - deg) / 360 + 1) % 1) * 256 - 6, 0, 12, 64),
    );
  });
}

export function gratingTexture(): CanvasTexture {
  return canvasTexture(
    32,
    32,
    (g) => {
      rect(g, '#1b1d1f', 0, 0, 32, 32);
      for (let i = 0; i < 32; i += 8) rect(g, '#9aa0a5', 0, i, 32, 3);
      for (let i = 0; i < 32; i += 16) rect(g, '#9aa0a5', i, 0, 2, 32);
    },
    false,
  );
}

export function dashTexture(): CanvasTexture {
  return canvasTexture(
    8,
    32,
    (g) => {
      rect(g, '#000', 0, 0, 8, 32);
      rect(g, '#fff', 0, 4, 8, 10);
    },
    false,
  );
}
