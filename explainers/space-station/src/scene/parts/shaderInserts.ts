export type Insert = readonly [chunk: string, code: string];

export function insertAfter(source: string, ...inserts: readonly Insert[]): string {
  return inserts.reduce((text, [chunk, code]) => text.replace(chunk, `${chunk}\n${code}`), source);
}

export function insertBefore(source: string, ...inserts: readonly Insert[]): string {
  return inserts.reduce((text, [chunk, code]) => text.replace(chunk, `${code}\n${chunk}`), source);
}
