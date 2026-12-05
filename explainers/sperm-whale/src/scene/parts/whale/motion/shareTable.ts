export type ShareTable = readonly (readonly [share: number, value: number])[];

export function interpolateTable(table: ShareTable, share: number, extendEnd = false): number {
  const first = table[0];
  if (share <= first[0]) return first[1];
  const last = table[table.length - 1];
  if (share >= last[0]) {
    if (!extendEnd) return last[1];
    const before = table[table.length - 2];
    return last[1] + ((share - last[0]) * (last[1] - before[1])) / (last[0] - before[0]);
  }
  let k = 0;
  while (share > table[k + 1][0]) k++;
  const t = (share - table[k][0]) / (table[k + 1][0] - table[k][0]);
  return table[k][1] + (table[k + 1][1] - table[k][1]) * t;
}
