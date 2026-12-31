import type { Mesh } from 'three';
import { clamp, lerp } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, ColumnId } from '../../ids';
import {
  COLUMNS,
  COLUMN_AT,
  COLUMN_FOOT_RADIUS,
  COLUMN_WIDENING,
  UMBRELLA_SHARE,
  VENTS,
  toMetres,
} from '../../model';
import { CLOUD } from '../../theme';
import { FADE_S } from '../constants';
import { buildCloud } from './cloud';
import type { Cloud } from './cloud';
import type { CloudLook, CloudShape } from './cloudShape';
import type { PartContext, SceneUnit } from './context';
import { Easing } from './easing';

export interface Plume extends SceneUnit {
  readonly cloud: Cloud;
  readonly mesh: Mesh;
}

const SPAN = [toMetres(VENTS.north[0]) * 0.8, toMetres(VENTS.north[2]) * 0.8] as const;
const FOOT = [toMetres(VENTS.north[0]) / 2, toMetres(VENTS.north[2]) / 2] as const;
const COLUMN_LEAN = 0.07;
const CAP = { below: 0.45, thick: 0.34, puff: 1.04, stem: 0.16 } as const;
const BEND = { trade: 0.34, southwest: 0.17 } as const;
const HAZE = 0.13;
const ABOVE = { topM: 2600, amount: 0.42 } as const;
const NO_ASH = { amount: 0, fromM: 0, reachM: 1, wideM: 1 } as const;
const NO_DUST = { ...NO_ASH, highM: 1 } as const;

function plumeShape({ plume, vents, wind, view }: AssemblyState): CloudShape {
  const { strength, topM } = plume;
  const tall = Math.max(vents.south.fountainM, vents.north.fountainM);
  const isAbove = view === 'downwindSw' || view === 'downwindNe';
  return {
    from: [FOOT[0] - 40 * strength, Math.max(15, tall * 0.92), FOOT[1]],
    foot: FOOT,
    span: SPAN,
    startM: lerp(13, 62, strength),
    topM: Math.max(200, (isAbove ? Math.min(ABOVE.topM, topM) : topM) - tall),
    growth: lerp(0.4, 0.23, clamp(strength * 2, 0, 1)),
    bend: BEND[wind] * lerp(2.4, 1, clamp(strength * 2, 0, 1)),
    cap: null,
  };
}

function plumeLook({ plume, view }: AssemblyState): CloudLook {
  const { strength } = plume;
  const isAbove = view === 'downwindSw' || view === 'downwindNe';
  const full = clamp((strength - HAZE) / (0.6 - HAZE), 0, 1);
  return {
    amount: isAbove ? ABOVE.amount : lerp(0.6, 1, full),
    density: lerp(3.4, 14, full),
    thinStart: lerp(0.3, 0.02, full),
    thinEnd: lerp(0.24, 1, full),
    pace: 0.05,
    grain: 0.36,
    curl: 2.1,
    wisp: lerp(5.4, 2.6, full),
    tone: CLOUD.white,
    footTone: '#d9cbb9',
    ashTone: '#75604b',
    dustTone: '#b3a088',
    ash: { amount: 0.0036 * full, fromM: 150, reachM: 620, wideM: 60 },
    dust: { amount: full, fromM: 90, reachM: 620, highM: 95, wideM: 75 },
  };
}

function columnShape(id: ColumnId, grown: number): CloudShape {
  const { topM, umbrellaRadius } = COLUMNS[id];
  const top = topM * lerp(0.04, 1, grown);
  const spread = clamp((grown - 0.55) / 0.45, 0, 1);
  return {
    from: [toMetres(COLUMN_AT[0]), 0, toMetres(COLUMN_AT[2])],
    foot: [0, 0],
    span: [0, 0],
    startM: toMetres(COLUMN_FOOT_RADIUS),
    topM: top * lerp(1 - UMBRELLA_SHARE * CAP.below, 1 - UMBRELLA_SHARE * CAP.stem, spread),
    growth: COLUMN_WIDENING,
    bend: COLUMN_LEAN,
    cap:
      spread > 0
        ? {
            atM: topM * (1 - UMBRELLA_SHARE * CAP.below),
            thickM: topM * UMBRELLA_SHARE * CAP.thick * lerp(0.6, 1, spread),
            settled: spread,
            spreadM: toMetres(umbrellaRadius) * CAP.puff * lerp(0.25, 1, spread),
          }
        : null,
  };
}

const COLUMN_LOOK: CloudLook = {
  amount: 1,
  density: 16,
  thinStart: 1,
  thinEnd: 1,
  pace: 0.035,
  grain: 0.3,
  curl: 2.7,
  wisp: 2.7,
  tone: '#b4aca6',
  footTone: '#4c4643',
  ashTone: CLOUD.ash,
  dustTone: CLOUD.dust,
  ash: NO_ASH,
  dust: NO_DUST,
};

const HIDDEN: CloudLook = { ...COLUMN_LOOK, amount: 0 };

export function buildPlume(context: PartContext): Plume {
  const cloud = buildCloud(context);
  const growth = new Easing(FADE_S.column, context.stillness);
  const { anchors } = context;
  const plumeRoot = anchorAt(cloud.mesh, 0, 0, 0);
  const columnRoot = anchorAt(cloud.mesh, ...COLUMN_AT);
  anchors.set('plume', anchorAt(plumeRoot, -1, 5.8, -1));
  anchors.set('helens', anchorAt(columnRoot, 0, 0.7 * (COLUMNS.helens.topM / 100), 0));
  anchors.set('pinatubo', anchorAt(columnRoot, 0, 0.7 * (COLUMNS.pinatubo.topM / 100), 0));
  let state: AssemblyState | null = null;
  const place = () => {
    if (!state) return;
    const { column, show, plume } = state;
    if (column) cloud.show(columnShape(column, growth.value), COLUMN_LOOK);
    else if (show.cloud) cloud.show(plumeShape(state), plumeLook(state));
    else cloud.show(plumeShape(state), HIDDEN);
    plumeRoot.visible = column === null && plume.strength > HAZE;
    columnRoot.visible = column !== null;
  };
  return {
    cloud,
    mesh: cloud.mesh,
    setState(next) {
      if (next.column && next.column !== state?.column && state) growth.restart();
      else if (!state) growth.aim(1);
      state = next;
      place();
    },
    update(deltaSeconds) {
      if (!growth.advance(deltaSeconds)) return cloud.isUnfinished();
      if (state?.column) place();
      return true;
    },
  };
}
