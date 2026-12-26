export type Insert = readonly [chunk: string, code: string];

export function insertAfter(source: string, ...inserts: readonly Insert[]): string {
  return inserts.reduce(
    (text, [chunk, code]) => text.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`),
    source,
  );
}
