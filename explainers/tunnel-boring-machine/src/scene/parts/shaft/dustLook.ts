import { Color } from 'three';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import { hash } from './geometry';

interface DustColours {
  lit: string;
  shade: string;
  sky: string;
  grain: string;
}

const DUST_COLOURS: Readonly<Record<Scheme, DustColours>> = {
  dark: { lit: '#ecd2a2', shade: '#5b544c', sky: '#64728a', grain: '#4b453d' },
  light: { lit: '#f8f1e4', shade: '#988f82', sky: '#aebdd0', grain: '#6c655a' },
};

const ATLAS_PX = 512;
const LOBES = 46;
const CELLS = 4;

export function dustColours(): Record<keyof DustColours, Color> {
  const look = DUST_COLOURS[activeScheme()];
  return {
    lit: new Color(look.lit),
    shade: new Color(look.shade),
    sky: new Color(look.sky),
    grain: new Color(look.grain),
  };
}

function lobe(g: CanvasRenderingContext2D, x: number, y: number, r: number, peak: number): void {
  const gradient = g.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, `rgba(255,255,255,${peak})`);
  gradient.addColorStop(0.55, `rgba(255,255,255,${peak * 0.7})`);
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

function paintCell(g: CanvasRenderingContext2D, c: number, cell: number): void {
  const [cx, cy] = [((c % 2) + 0.5) * cell, (Math.floor(c / 2) + 0.5) * cell];
  for (let i = 0; i < LOBES; i++) {
    const k = c * 211 + i * 3.7;
    const angle = hash(k + 1) * Math.PI * 2;
    const core = i < LOBES / 3;
    const reach = cell * (core ? 0.12 : 0.27) * Math.sqrt(hash(k + 2));
    const r = cell * (core ? 0.17 + 0.08 * hash(k + 3) : 0.07 + 0.1 * hash(k + 3));
    const peak = core ? 0.2 + 0.1 * hash(k + 4) : 0.14 + 0.16 * hash(k + 4);
    lobe(g, cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach * 0.85, r, peak);
  }
}

export function paintDustAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS_PX;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.fillStyle = '#000';
  g.fillRect(0, 0, ATLAS_PX, ATLAS_PX);
  for (let c = 0; c < CELLS; c++) paintCell(g, c, ATLAS_PX / 2);
  return canvas;
}
