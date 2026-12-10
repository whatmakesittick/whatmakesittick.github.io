import type { Color } from 'three';

const LUMA = { r: 0.2126, g: 0.7152, b: 0.0722 } as const;

export function inject(source: string, marker: string, chunk: string, before = false): string {
  if (!source.includes(marker)) return source;
  return source.replace(marker, before ? `${chunk}\n${marker}` : `${marker}\n${chunk}`);
}

export function linearLuma(color: Color): number {
  return LUMA.r * color.r + LUMA.g * color.g + LUMA.b * color.b;
}
