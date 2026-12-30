import { clamp, lerp } from '@core/math';
import { TWILIGHT } from '../model';
import { SKY } from '../theme';

type Stop = readonly [brightness: number, color: string];

const STOPS: readonly Stop[] = [
  [0, SKY.twilight],
  [0.5, SKY.steel],
  [1, SKY.noon],
];
const CHANNELS = [1, 3, 5] as const;
const HEX = 16;

function channelsOf(color: string): readonly number[] {
  return CHANNELS.map((start) => parseInt(color.slice(start, start + 2), HEX));
}

function mixed(from: string, to: string, share: number): string {
  const [start, end] = [channelsOf(from), channelsOf(to)];
  return `rgb(${start.map((value, index) => Math.round(lerp(value, end[index], share))).join(' ')})`;
}

export function skyColour(light: number): string {
  const brightness = 1 - Math.log(clamp(light, TWILIGHT, 1)) / Math.log(TWILIGHT);
  const next = Math.max(
    1,
    STOPS.findIndex(([stop]) => stop >= brightness),
  );
  const [[low, from], [high, to]] = [STOPS[next - 1], STOPS[next]];
  return mixed(from, to, (brightness - low) / (high - low));
}
