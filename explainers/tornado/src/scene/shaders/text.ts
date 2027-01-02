const DIGITS = 6;

export function f(value: number): string {
  const text = String(Number(value.toPrecision(DIGITS)));
  return /[.e]/.test(text) ? text : `${text}.`;
}

export function vec(...values: readonly number[]): string {
  return `vec${values.length}(${values.map(f).join(', ')})`;
}
