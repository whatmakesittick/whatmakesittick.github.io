import type { CityInstance } from './city';

const CELL_M = 40;
const REACH_Z_M = 220;

export class Footprints {
  private readonly cells = new Map<number, CityInstance[]>();

  constructor(items: Iterable<CityInstance>) {
    for (const item of items) {
      if ((item.y ?? 0) > 0 || Math.abs(item.z) > REACH_Z_M) continue;
      const reach = Math.hypot(item.w, item.d) / 2;
      for (
        let cx = Math.floor((item.x - reach) / CELL_M);
        cx <= Math.floor((item.x + reach) / CELL_M);
        cx += 1
      ) {
        for (
          let cz = Math.floor((item.z - reach) / CELL_M);
          cz <= Math.floor((item.z + reach) / CELL_M);
          cz += 1
        ) {
          const key = this.key(cx, cz);
          this.cells.set(key, [...(this.cells.get(key) ?? []), item]);
        }
      }
    }
  }

  private key(cx: number, cz: number): number {
    return cx * 4096 + cz;
  }

  heightAt(x: number, z: number): number {
    let top = 0;
    for (const item of this.cells.get(this.key(Math.floor(x / CELL_M), Math.floor(z / CELL_M))) ??
      []) {
      const c = Math.cos(item.yaw);
      const s = Math.sin(item.yaw);
      const dx = x - item.x;
      const dz = z - item.z;
      const u = dx * c - dz * s;
      const v = dx * s + dz * c;
      if (Math.abs(u) <= item.w / 2 && Math.abs(v) <= item.d / 2) top = Math.max(top, item.h);
    }
    return top;
  }
}
