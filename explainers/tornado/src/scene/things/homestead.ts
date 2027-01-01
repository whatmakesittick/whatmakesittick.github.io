import { Group } from 'three';
import { QUIET_GUST_KMH } from '../../model';
import type { AssemblyState } from '../../ids';
import { Follower } from './follower';
import { House } from './house/house';
import type { Thing, ThingContext } from './thing';
import { Trees } from './yard/trees';
import { Yard } from './yard/yard';

const FOLLOWS_S = 0.16;

export class Homestead implements Thing {
  readonly root = new Group();
  private readonly parts: readonly [Yard, Trees, House];
  private readonly gust: Follower;

  constructor(context: ThingContext) {
    this.parts = [new Yard(context), new Trees(context), new House(context)];
    this.gust = new Follower(QUIET_GUST_KMH, context.stillness ? 0 : FOLLOWS_S);
    this.root.name = 'homestead';
    this.root.visible = false;
    this.root.add(...this.parts.map(({ root }) => root));
    this.blow();
  }

  take({ house }: AssemblyState): void {
    const arrives = !this.root.visible;
    this.root.visible = house !== null;
    if (!house) return;
    if (!arrives) {
      this.gust.aim(house.gustKmh);
      return;
    }
    this.gust.jump(house.gustKmh);
    this.blow();
  }

  update(_stormSeconds: number, tornadoSeconds: number, seconds: number): boolean {
    if (!this.root.visible) return false;
    const isBlowing = this.gust.update(seconds);
    if (isBlowing) this.blow();
    return isBlowing || tornadoSeconds > 0;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.parts.forEach((part) => part.dispose());
  }

  private blow(): void {
    this.parts.forEach((part) => part.blow(this.gust.value));
  }
}
