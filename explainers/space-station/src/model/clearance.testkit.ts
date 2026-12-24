import type { StationPoint } from './frame';
import { BIG_RADIATOR } from './layout';

export interface Block {
  readonly low: StationPoint;
  readonly high: StationPoint;
}

const PANEL_MARGIN = 0.25;
const SAMPLES = 120;

function inside(value: number, low: number, high: number): boolean {
  return value > low - PANEL_MARGIN && value < high + PANEL_MARGIN;
}

export function packHits(angle: number, side: 1 | -1, block: Block): boolean {
  const { axis, root, length, packY, width, gap, perSide } = BIG_RADIATOR;
  const half = (perSide * width + (perSide - 1) * gap) / 2;
  const near = side * packY - half;
  const far = side * packY + half;
  if (far < block.low[1] || near > block.high[1]) return false;
  for (let i = 0; i <= SAMPLES; i += 1) {
    const reach = root + (length * i) / SAMPLES;
    const x = axis[0] - Math.cos(angle) * reach;
    const z = axis[2] - Math.sin(angle) * reach;
    if (inside(x, block.low[0], block.high[0]) && inside(z, block.low[2], block.high[2]))
      return true;
  }
  return false;
}
