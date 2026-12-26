import { TIMES_S } from '../constants';
import { Level } from '../motions';

export interface Pooled<Item> {
  readonly item: Item;
  readonly level: Level;
  key: string | null;
}

export class KeyedPool<Item> {
  readonly all: readonly Pooled<Item>[];

  constructor(size: number, make: (index: number) => Item) {
    this.all = Array.from({ length: size }, (_, index) => ({
      item: make(index),
      level: new Level(0, TIMES_S.fade),
      key: null,
    }));
  }

  want(keys: readonly string[], jump: boolean): void {
    this.all.forEach((slot) => {
      slot.level.target = Number(slot.key !== null && keys.includes(slot.key));
    });
    keys
      .filter((key) => !this.all.some((slot) => slot.key === key))
      .forEach((key) => {
        const idle = [...this.all]
          .filter(({ level }) => level.target === 0)
          .sort((a, b) => a.level.value - b.level.value)[0];
        idle.key = key;
        idle.level.value = 0;
        idle.level.target = 1;
      });
    if (jump) this.all.forEach(({ level }) => level.jump(level.target));
  }

  of(key: string): Pooled<Item> | undefined {
    return this.all.find((slot) => slot.key === key);
  }

  advance(deltaSeconds: number): boolean {
    return this.all.reduce((moving, { level }) => level.advance(deltaSeconds) || moving, false);
  }
}
