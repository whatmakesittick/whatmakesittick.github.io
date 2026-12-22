import type { Random } from '@core/random';

export function inDisc(random: Random): [number, number] {
  const radius = Math.sqrt(random());
  const angle = random() * Math.PI * 2;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}
