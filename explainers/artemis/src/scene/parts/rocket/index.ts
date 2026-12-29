import type { Group } from 'three';
import { smoothstep } from '@core/math';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { AssemblyState } from '../../../ids';
import { MOMENTS } from '../../../model/moments';
import { applyPose } from '../../pose';
import type { PartContext, SceneUnit } from '../context';
import { level } from '../context';
import { Easing } from '../easing';
import { Skins } from '../skin';
import { buildBoosters } from './boosters';
import { buildCore } from './core';
import { buildCabin, buildModule, buildPanels, buildTower } from './orion';
import { buildPieces, placePieces } from './pieces';
import { buildUpper } from './upper';
import type { Steps } from '@core/scene/pacing';

const CHARRING = { from: 30, to: 190 } as const;
const OPENING_S = 0.35;

export interface Rocket extends SceneUnit {
  readonly group: Group;
  readonly axis: Group;
}

export function* buildRocket(context: PartContext): Steps<Rocket> {
  const group = namedGroup('vehicle');
  const axis = namedGroup('axis', group);
  const pieces = buildPieces(context, group);
  const core = buildCore(context, pieces.core);
  yield;
  const boosters = buildBoosters(context, pieces);
  yield;
  const upper = buildUpper(context, pieces.upper);
  yield;
  const wings = buildModule(context, pieces.module);
  yield;
  const fade = level(1);
  const holder = {
    group: namedGroup('cabin', axis),
    skins: new Skins(context, fade),
    fade,
    pivot: 0,
  };
  const burn = { uChar: level(0), uEmber: level(0), uTime: context.air.uniforms.uTime };
  const cabin = buildCabin(context, { holder, cover: pieces.cover, burn });
  yield;
  const tower = buildTower(context, pieces.tower);
  const panels = buildPanels(pieces.panels);
  context.anchors.set('orion', anchorAt(axis, 0, 83, 2.4));
  const cut = new Easing(OPENING_S, context.stillness);
  let covered = true;
  const showOrion = (open: number) => {
    tower.show(open);
    cabin.show(open, covered);
  };
  return {
    group,
    axis,
    update(deltaSeconds) {
      if (!cut.advance(deltaSeconds)) return false;
      const open = cut.value;
      [core, boosters, upper].forEach((body) => body.show(open));
      showOrion(open);
      return true;
    },
    setState(state: AssemblyState) {
      cut.aim(state.look === 'cut' ? 1 : 0);
      const open = cut.value;
      [core, boosters, upper].forEach((body) => body.setState(state, open));
      covered = state.pieces.tower.state === 'on';
      showOrion(open);
      group.visible = state.map === null;
      applyPose(axis, state.pose);
      placePieces(pieces, state);
      wings.show(state.wings);
      const { run, seconds, fire } = state;
      const charred = smoothstep(seconds - MOMENTS.air, CHARRING.from, CHARRING.to);
      burn.uChar.value = run.kind === 'flight' ? charred : 0;
      burn.uEmber.value = Math.min(1, 1.6 * fire.heat);
      const { spread, turn, state: panelState } = state.pieces.panels;
      pieces.panels.group.rotateZ(-turn);
      panels.show(spread, turn);
      if (panelState === 'on') pieces.module.group.visible = false;
    },
  };
}
