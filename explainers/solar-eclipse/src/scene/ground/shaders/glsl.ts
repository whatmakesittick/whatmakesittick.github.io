import { Color } from 'three';

const DIGITS = 6;

export function f(value: number): string {
  const text = String(Number(value.toPrecision(DIGITS)));
  return /[.e]/.test(text) ? text : `${text}.`;
}

export function toneOf(tone: string): string {
  const { r, g, b } = new Color(tone);
  return `vec3(${[r, g, b].map(f).join(', ')})`;
}

export function vec3(values: readonly number[]): string {
  return `vec3(${values.map(f).join(', ')})`;
}
