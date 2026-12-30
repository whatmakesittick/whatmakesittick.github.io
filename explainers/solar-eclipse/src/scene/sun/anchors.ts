import type { Group, Object3D } from 'three';
import { FULL_TURN } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { PartId, SunReading, Vec2 } from '../../ids';
import { angleOf, atAngle } from '../../model';
import type { Bead } from '../../model';
import { RIM_LIGHT, SOLAR_NORTH } from './constants';
import { NEUTRAL_LINES } from './field';
import { FLAME_SHAPES } from './flames';

const IN_FRONT = 0.01;
const STREAMER_AT = 2.1;
const CORONA_AT = 1.4;
const CORONA_BESIDE = 0.75;
const PROMINENCE_UP = 0.8;
const MOON_INSIDE = 0.55;
const REST: Vec2 = [-Math.SQRT1_2, Math.SQRT1_2];
const STILL = 0.02;

type SunPart =
  'corona' | 'streamer' | 'prominence' | 'pinkRim' | 'diamond' | 'bead' | 'moonDisc' | 'sunDisc';

export class SunAnchors {
  readonly map: ReadonlyMap<PartId, Object3D>;
  private readonly parts: Readonly<Record<SunPart, Object3D>>;

  constructor(root: Group) {
    const add = () => anchorAt(root, 0, 0, IN_FRONT);
    this.parts = {
      corona: add(),
      streamer: add(),
      prominence: add(),
      pinkRim: add(),
      diamond: add(),
      bead: add(),
      moonDisc: add(),
      sunDisc: add(),
    };
    this.map = new Map(Object.entries(this.parts) as [PartId, Object3D][]);
  }

  setState(reading: SunReading, brightest: Bead | null): void {
    const { look, zenithAngle, filter } = reading;
    const { offset, ratio, separation } = look;
    const solar = SOLAR_NORTH - zenithAngle;
    const streamers = NEUTRAL_LINES.flat().map(({ angle }) => angle + solar);
    const rightmost = streamers.reduce((best, angle) =>
      atAngle(angle)[0] > atAngle(best)[0] ? angle : best,
    );
    this.place('streamer', atAngle(rightmost), STREAMER_AT);
    this.place('corona', atAngle(FULL_TURN * CORONA_BESIDE), CORONA_AT);
    const tallest = FLAME_SHAPES[0];
    this.place('prominence', atAngle(tallest.x + solar), 1 + tallest.z * PROMINENCE_UP);
    const away: Vec2 =
      separation < STILL ? REST : [-offset[0] / separation, -offset[1] / separation];
    this.place('pinkRim', atAngle(angleOf(away)), 1 + RIM_LIGHT.depth / 2);
    this.parts.pinkRim.visible = !filter && ratio - separation < 1 + RIM_LIGHT.depth;
    const free = Math.min(1, Math.max(-1, ratio - separation));
    this.place('sunDisc', away, (free + 1) / 2);
    const inside = Math.min(separation, ratio * MOON_INSIDE);
    this.parts.moonDisc.position.set(
      offset[0] + away[0] * inside,
      offset[1] + away[1] * inside,
      IN_FRONT,
    );
    for (const part of ['bead', 'diamond'] as const) {
      this.parts[part].visible = brightest !== null;
      if (brightest) this.place(part, brightest.at, 1);
    }
  }

  private place(part: SunPart, [right, up]: Vec2, radius: number): void {
    this.parts[part].position.set(right * radius, up * radius, IN_FRONT);
  }
}
