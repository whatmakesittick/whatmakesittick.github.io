import { clamp, lerp } from '@core/math';
import type { Profile } from './revolve';

export interface LevelTable {
  readonly heights: readonly number[];
  readonly volumes: readonly number[];
}

const DEFAULT_STEPS = 160;
const ML_PER_CUBIC_METRE = 1e6;

function radiusAt(profile: Profile, y: number): number {
  const upper = profile.findIndex(([, height]) => height >= y);
  if (upper < 0) return profile[profile.length - 1][0];
  if (upper === 0) return profile[0][0];
  const [r0, y0] = profile[upper - 1];
  const [r1, y1] = profile[upper];
  return y1 === y0 ? r1 : lerp(r0, r1, (y - y0) / (y1 - y0));
}

export function levelTable(
  wall: Profile,
  area: (radius: number) => number,
  steps = DEFAULT_STEPS,
): LevelTable {
  const bottom = wall[0][1];
  const top = wall[wall.length - 1][1];
  const heights = [bottom];
  const volumes = [0];
  for (let step = 1; step <= steps; step += 1) {
    const y0 = lerp(bottom, top, (step - 1) / steps);
    const y1 = lerp(bottom, top, step / steps);
    const slice = area(radiusAt(wall, (y0 + y1) / 2)) * (y1 - y0) * ML_PER_CUBIC_METRE;
    heights.push(y1);
    volumes.push(volumes[step - 1] + slice);
  }
  return { heights, volumes };
}

export function levelAtVolume(table: LevelTable, millilitres: number): number {
  const { heights, volumes } = table;
  const wanted = clamp(millilitres, 0, volumes[volumes.length - 1]);
  const upper = Math.max(
    1,
    volumes.findIndex((volume) => volume >= wanted),
  );
  const share = (wanted - volumes[upper - 1]) / (volumes[upper] - volumes[upper - 1] || 1);
  return lerp(heights[upper - 1], heights[upper], share);
}
