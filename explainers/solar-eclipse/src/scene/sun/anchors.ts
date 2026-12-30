import type { Group, Object3D } from 'three';
import { FULL_TURN, wrapInto } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { LocalLook, PartId, SunReading, Vec2 } from '../../ids';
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
const FLAME_SEEN = 0.45;
const PINK_SEEN = { least: 0.4, most: 0.85 } as const;
const PINK_SEARCH = { step: 0.01, reach: 0.6, besideTheBead: 0.14 } as const;
const MOON_INSIDE = 0.55;
const REST: Vec2 = [-Math.SQRT1_2, Math.SQRT1_2];
const STILL = 0.02;

type SunPart =
  'corona' | 'streamer' | 'prominence' | 'pinkRim' | 'diamond' | 'bead' | 'moonDisc' | 'sunDisc';

function moonEdgeAt({ offset, ratio }: LocalLook, angle: number): number {
  const [right, up] = atAngle(angle);
  const along = right * offset[0] + up * offset[1];
  const across = right * offset[1] - up * offset[0];
  return Math.abs(across) < ratio ? along + Math.sqrt(ratio * ratio - across * across) : 0;
}

function apart(one: number, other: number): number {
  return Math.abs(wrapInto(one - other + Math.PI, FULL_TURN) - Math.PI);
}

function pinkAngle(look: LocalLook, middle: number, brightest: Bead | null): number | undefined {
  const { step, reach, besideTheBead } = PINK_SEARCH;
  for (let beside = 0; beside <= reach; beside += step) {
    for (const angle of [middle + beside, middle - beside]) {
      const seen = (1 + RIM_LIGHT.depth - moonEdgeAt(look, angle)) / RIM_LIGHT.depth;
      const clear = !brightest || apart(angle, brightest.angle) >= besideTheBead;
      if (clear && seen >= PINK_SEEN.least && seen <= PINK_SEEN.most) return angle;
    }
  }
  return undefined;
}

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
    this.placeProminence(look, solar);
    const away: Vec2 =
      separation < STILL ? REST : [-offset[0] / separation, -offset[1] / separation];
    const pink = filter ? undefined : pinkAngle(look, angleOf(away), brightest);
    this.parts.pinkRim.visible = pink !== undefined;
    if (pink !== undefined) this.place('pinkRim', atAngle(pink), 1 + RIM_LIGHT.depth);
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

  private placeProminence(look: LocalLook, solar: number): void {
    const shown = FLAME_SHAPES.find(
      ({ x, z }) => 1 + z - moonEdgeAt(look, x + solar) >= z * FLAME_SEEN,
    );
    this.parts.prominence.visible = shown !== undefined;
    if (shown) this.place('prominence', atAngle(shown.x + solar), 1 + shown.z * PROMINENCE_UP);
  }

  private place(part: SunPart, [right, up]: Vec2, radius: number): void {
    this.parts[part].position.set(right * radius, up * radius, IN_FRONT);
  }
}
