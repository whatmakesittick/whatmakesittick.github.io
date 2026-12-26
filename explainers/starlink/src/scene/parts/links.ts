import type { Vector3 } from 'three';
import type { Group, IUniform, Object3D } from 'three';
import { lerp } from '@core/math';
import { MEDIA } from '../../theme';
import { LAYERS } from '../constants';
import { Cone } from './cone';
import type { PartContext } from './context';
import { GROUND_LINE } from './places';
import type { GroundArc } from './places';
import { Thread } from './thread';

const RADIO = { corePx: 1.5, haloPx: 7, haze: 0.22, narrow: 0.035, wide: 0.46 } as const;
const RADIO_LEVELS = { rest: 0.26, lit: 0.46, line: 0.42, litLine: 0.95 } as const;
const LASER = { corePx: 1.7, haloPx: 9, haze: 0.42 } as const;
const LASER_LEVELS = { rest: 0.62, lit: 1.12 } as const;
const FIBRE = { corePx: 2.3, haloPx: 9, haze: 0.4, steps: 40, solid: true } as const;
const FIBRE_LEVELS = { rest: 0.66, lit: 1.12 } as const;
export const FIBRE_BEND = 0.011;

export interface LinkLook {
  readonly level: number;
  readonly lit: number;
}

export class RadioBeam {
  readonly parts: readonly Object3D[];
  private readonly cone: Cone;
  private readonly line: Thread;

  constructor(context: PartContext, presence: IUniform<number>) {
    const { radio: color } = MEDIA;
    this.cone = new Cone(context, 'radio', { color, fades: [0.04, 0.1] }, presence);
    this.line = new Thread(context, 'radio', 1, { color, ...RADIO, order: LAYERS.links }, presence);
    this.parts = [this.cone.mesh, this.line.mesh];
  }

  draw(from: Vector3, to: Vector3, widening: number, scale: number): void {
    const start = lerp(RADIO.wide, RADIO.narrow, widening) * scale;
    const end = lerp(RADIO.narrow, RADIO.wide, widening) * scale;
    this.cone.stretch(from, to, start, end);
    this.line.straight(from, to);
    this.cone.flow = widening * 2 - 1;
  }

  look({ level, lit }: LinkLook): void {
    this.cone.brightness = lerp(RADIO_LEVELS.rest, RADIO_LEVELS.lit, lit) * level;
    this.line.brightness = lerp(RADIO_LEVELS.line, RADIO_LEVELS.litLine, lit) * level;
  }
}

export class LaserLink {
  readonly thread: Thread;

  constructor(context: PartContext, presence: IUniform<number>) {
    const look = { color: MEDIA.laser, ...LASER, order: LAYERS.links };
    this.thread = new Thread(context, 'laser', 1, look, presence);
  }

  look({ level, lit }: LinkLook): void {
    this.thread.brightness = lerp(LASER_LEVELS.rest, LASER_LEVELS.lit, lit) * level;
  }
}

export class Fibre {
  private readonly thread: Thread;

  constructor(context: PartContext, presence: IUniform<number>, home: Group) {
    const look = { color: MEDIA.fibre, ...FIBRE, order: LAYERS.links };
    this.thread = new Thread(context, 'cable', FIBRE.steps, look, presence);
    home.add(this.thread.mesh);
  }

  draw(arc: GroundArc): void {
    this.thread.draw((share, into) => fibrePlace(arc, share, into));
  }

  look({ level, lit }: LinkLook): void {
    this.thread.brightness = lerp(FIBRE_LEVELS.rest, FIBRE_LEVELS.lit, lit) * level;
  }
}

export function fibrePlace(arc: GroundArc, share: number, into: Vector3): Vector3 {
  const bend = FIBRE_BEND * Math.sin(Math.PI * share) * Math.sin(Math.PI * (0.35 + 1.25 * share));
  return arc.at(share, GROUND_LINE, bend, into);
}
