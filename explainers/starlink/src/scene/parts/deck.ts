import type { Group, IUniform, Material, Mesh, Object3D, Texture } from 'three';
import { FULL_TURN, toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { AntennasId } from '../../ids';
import { SOURCE_COUNTS } from '../../model/beam';
import { DECK } from '../../model/layout';
import { TIMES_S } from '../constants';
import { oceanTile } from '../geometry/oceanTile';
import { settled } from '../motions';
import type { WaveUniforms } from './antennas';
import type { PartContext } from './context';
import { buildDome } from './dome';
import { buildSea } from './sea';
import { buildWaves } from './waves';

const BEAT_S = 1.7;
const LABEL_AT = 3.6;
const AIM_WITHIN = 0.02;

export interface DeckPresence {
  readonly sky: IUniform<number>;
  readonly waves: IUniform<number>;
}

export class Deck {
  readonly group: Group = namedGroup('deck');
  private readonly waves: WaveUniforms;
  private readonly holder: Group;
  private readonly backdrop: readonly Mesh[];
  private readonly plane: Object3D;
  private readonly label: Object3D;
  private aimDeg = 0;
  private targetDeg = 0;

  constructor(
    context: PartContext,
    waves: WaveUniforms,
    presence: DeckPresence,
    noise: Texture,
    tile: Texture,
  ) {
    this.waves = waves;
    this.holder = namedGroup('beam', this.group);
    this.holder.rotation.y = Math.PI / 4;
    this.plane = buildWaves(context, waves, presence.waves);
    this.label = anchorAt(this.plane, 0, LABEL_AT, 0);
    this.holder.add(this.plane);
    this.backdrop = [
      buildDome(context, noise, presence.sky),
      buildSea(context, tile, presence.sky),
    ];
    this.group.add(...this.backdrop);
    context.anchors.set('waves', this.label);
  }

  show(aimDeg: number, antennas: AntennasId, beams: boolean, jump: boolean): void {
    this.targetDeg = aimDeg;
    this.waves.uSources.value = SOURCE_COUNTS[antennas];
    this.plane.visible = beams;
    if (jump) this.lean(aimDeg);
  }

  fade(opacity: number): void {
    const [, sea] = this.backdrop;
    this.backdrop.forEach((mesh) => {
      mesh.visible = opacity > 0;
    });
    (sea.material as Material).depthWrite = opacity >= 1;
  }

  standOn(dishY: number): void {
    this.holder.position.y = dishY;
    this.holder.scale.setScalar(Math.max(dishY / DECK.dishFaceY, 1e-5));
  }

  beat(seconds: number): void {
    this.waves.uBeat.value = ((seconds % BEAT_S) / BEAT_S) * FULL_TURN;
  }

  advance(deltaSeconds: number): boolean {
    if (this.aimDeg === this.targetDeg) return false;
    this.lean(settled(this.aimDeg, this.targetDeg, deltaSeconds, TIMES_S.aimSettles, AIM_WITHIN));
    return this.aimDeg !== this.targetDeg;
  }

  private lean(aimDeg: number): void {
    this.aimDeg = aimDeg;
    const aim = toRadians(aimDeg);
    this.waves.uLean.value = Math.sin(aim);
    this.label.position.set(Math.sin(aim) * LABEL_AT, Math.cos(aim) * LABEL_AT, 0);
  }
}

export function* buildDeck(
  context: PartContext,
  waves: WaveUniforms,
  presence: DeckPresence,
  noise: Texture,
): Steps<Deck> {
  const tile = context.tracker.track(yield* oceanTile());
  yield;
  return new Deck(context, waves, presence, noise, tile);
}
