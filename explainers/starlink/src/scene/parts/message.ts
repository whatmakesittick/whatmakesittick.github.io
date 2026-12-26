import { Color, Vector3 } from 'three';
import type { IUniform, Object3D } from 'three';
import { lerp, smoothstep } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { MessageReading } from '../../ids';
import { MESSAGE } from '../../theme';
import { LAYERS } from '../constants';
import type { PartContext } from './context';
import { Glow } from './glow';
import { Thread } from './thread';

const TAIL = { units: 1.2, steps: 14, corePx: 5, haloPx: 14, haze: 0.5, solid: true } as const;
const BALL = { px: 42, size: 0.3 } as const;
const RING_PX = 46;
const TURNS_FROM = 0.82;

const BALL_GLSL = /* glsl */ `
  float core = smoothstep(.31, .25, r);
  float halo = pow(1. - r, 2.4);
  float breath = 1. + .16 * sin(uTime * 3.2) * uShare;
  light = mix(uColour, vec3(1.), exp(-r * r * 60.) * .9) * core * 1.05 + uColour * halo * (1. - core) * .7 * breath;
  cover = max(core, halo * .3);
`;

const RING_GLSL = /* glsl */ `
  float blur = fwidth(r);
  float band = smoothstep(.075 + blur, .075 - blur, abs(r - .84));
  float turn = fract(atan(vAt.x, vAt.y) / 6.2831853 + 1.);
  float done = smoothstep(uShare + .012, uShare - .012, turn);
  light = uColour * band * mix(.1, 1.1, done);
  cover = band * .6;
`;

const QUESTION = new Color(MESSAGE.question);
const ANSWER = new Color(MESSAGE.answer);

export type WayPoint = (share: number, into: Vector3) => Vector3;

export class Message {
  readonly parts: readonly Object3D[];
  private readonly ball: Glow;
  private readonly ring: Glow;
  private readonly tail: Thread;
  private readonly waiting: IUniform<number> = { value: 0 };
  private readonly waited: IUniform<number> = { value: 0 };
  private readonly place = new Vector3();
  private readonly tone = new Color();

  constructor(context: PartContext, presence: IUniform<number>) {
    const { question: color } = MESSAGE;
    const order = LAYERS.message;
    this.ball = new Glow(
      context,
      'message',
      { color, leastPx: BALL.px, size: BALL.size, nearer: 1.4, order, fragment: BALL_GLSL },
      presence,
      { uShare: this.waiting },
    );
    this.ring = new Glow(
      context,
      'message',
      { color, leastPx: RING_PX, nearer: 1.4, order, fragment: RING_GLSL },
      presence,
      { uShare: this.waited },
    );
    this.tail = new Thread(
      context,
      'message',
      TAIL.steps,
      { color, ...TAIL, order: LAYERS.trails, tailed: true },
      presence,
    );
    this.parts = [this.tail.mesh, this.ball.mesh, this.ring.mesh];
    context.anchors.set('message', anchorAt(this.ball.mesh, 0, 0, 0));
  }

  show({ kind, where, share, answer }: MessageReading, way: WayPoint, length: number): void {
    const isWaiting = kind === 'wait';
    way(share, this.place);
    this.ball.mesh.position.copy(this.place);
    this.ring.mesh.position.copy(this.place);
    this.ring.brightness = Number(isWaiting);
    this.waiting.value = Number(isWaiting);
    this.waited.value = share;
    const turning = where === 'server' ? smoothstep(share, TURNS_FROM, 1) : 0;
    this.tone.copy(QUESTION).lerp(ANSWER, answer ? 1 : turning);
    [this.ball, this.ring, this.tail].forEach((part) => part.tint(this.tone));
    this.tail.brightness = isWaiting ? 0 : 1.15;
    if (isWaiting) return;
    const start = Math.max(0, share - TAIL.units / length);
    this.tail.draw((step, into) => way(lerp(start, share, step), into));
  }
}
