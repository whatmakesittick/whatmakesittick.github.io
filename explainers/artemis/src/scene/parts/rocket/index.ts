import type { Group } from 'three';
import { smoothstep } from '@core/math';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { AssemblyState } from '../../../ids';
import { MOMENTS } from '../../../model/moments';
import { applyPose } from '../../pose';
import type { PartContext, SceneUnit } from '../context';
import { level } from '../context';
import { Skins } from '../skin';
import { buildBoosters } from './boosters';
import { buildCore } from './core';
import { buildCabin, buildModule, buildPanels, buildTower } from './orion';
import { buildPieces, placePieces } from './pieces';
import { buildUpper } from './upper';
import type { Steps } from '@core/scene/pacing';

const CHARRING = { from: 30, to: 190 } as const;

export interface Rocket extends SceneUnit {
  readonly group: Group;
  readonly axis: Group;
}

export function* buildRocket(context: PartContext): Steps<Rocket> {
  const group = namedGroup('vehicle');
  const axis = namedGroup('axis', group);
  const pieces = buildPieces(context, group);
  buildCore(context, pieces.core);
  yield;
  buildBoosters(context, pieces);
  yield;
  buildUpper(context, pieces.upper);
  yield;
  const wings = buildModule(context, pieces.module);
  yield;
  const cabin = namedGroup('cabin', axis);
  const burn = { uChar: level(0), uEmber: level(0), uTime: context.air.uniforms.uTime };
  const skins = new Skins(context, level(1));
  buildCabin(context, { group: cabin, skins, cover: pieces.cover, burn });
  yield;
  buildTower(context, pieces.tower);
  const panels = buildPanels(pieces.panels);
  context.anchors.set('orion', anchorAt(axis, 0, 83, 2.4));
  return {
    group,
    axis,
    setState(state: AssemblyState) {
      group.visible = state.map === null;
      applyPose(axis, state.pose);
      placePieces(pieces, state);
      wings.show(state.wings);
      const { run, seconds, fire } = state;
      const charred = smoothstep(seconds - MOMENTS.air, CHARRING.from, CHARRING.to);
      burn.uChar.value = run.kind === 'flight' ? charred : 0;
      burn.uEmber.value = Math.min(1, 1.6 * fire.heat);
      const { spread, turn } = state.pieces.panels;
      pieces.panels.group.rotateZ(-turn);
      panels.show(spread, turn);
    },
  };
}
