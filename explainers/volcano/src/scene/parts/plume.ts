import type { Mesh, Vector2 } from 'three';
import { clamp, lerp, smoothstep, toRadians } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, ColumnId, Direction, LookId, Point } from '../../ids';
import { COLUMNS, UMBRELLA_SHARE, VENTS, toMetres, toUnits } from '../../model';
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
const COLUMN = {
  at: { whole: [-1500, -400], cut: [-850, -1700] },
  over: 1.045,
  lean: 0.09,
  capAt: 0.86,
  thick: 0.62,
  low: 0.05,
  risen: 0.75,
  spreads: 0.5,
  turnDeg: 80,
  least: 0.22,
} as const;
const BEND = { trade: 0.8, southwest: 0.45 } as const;
const BUILD: Readonly<Record<ColumnId, Record<'footM' | 'widening' | 'seed', number>>> = {
  helens: { footM: 1100, widening: 0.14, seed: 0 },
  pinatubo: { footM: 1400, widening: 0.145, seed: 0.37 },
};
const HAZE = 0.13;
const FULL = 0.6;
const COLUMN_IDS = ['helens', 'pinatubo'] as const;
const UP: Direction = [0, 1, 0];
const ABOVE = {
  topM: 1150,
  bend: { trade: 4, southwest: 3.3 },
  startM: 80,
  growth: 0.15,
  fade: 1,
  ash: { amount: 0.002, fromM: 200, reachM: 2600, wideM: 190 },
} as const;
const LABEL = { upright: [-1, 5.8, -1], leaning: 0.5, column: 0.7 } as const;
const NO_ASH = { amount: 0, fromM: 0, reachM: 1, wideM: 1 } as const;
const NO_DUST = { ...NO_ASH, highM: 1 } as const;

function isAbove({ view }: AssemblyState): boolean {
  return view === 'downwindSw' || view === 'downwindNe';
}

function plumeShape(state: AssemblyState): CloudShape {
  const { plume, vents, wind } = state;
  const { strength, topM } = plume;
  const tall = Math.max(vents.south.fountainM, vents.north.fountainM);
  const from: Point = [FOOT[0] - 40 * strength, Math.max(15, tall * 0.92), FOOT[1]];
  const body = { from, foot: FOOT, span: SPAN, seed: 0, cap: null };
  if (isAbove(state))
    return {
      ...body,
      startM: ABOVE.startM,
      topM: Math.min(ABOVE.topM, topM),
      growth: ABOVE.growth,
      bend: ABOVE.bend[wind],
    };
  const steady = clamp(strength * 2, 0, 1);
  return {
    ...body,
    startM: lerp(13, 62, strength),
    topM: Math.max(200, topM - tall),
    growth: lerp(0.4, 0.23, steady),
    bend: BEND[wind] * lerp(2.4, 1, steady),
  };
}

function plumeLook(state: AssemblyState): CloudLook {
  const { strength } = state.plume;
  const above = isAbove(state);
  const full = clamp((strength - HAZE) / (FULL - HAZE), 0, 1);
  return {
    amount: lerp(0.6, 1, full),
    density: lerp(3.4, 14, full),
    thinStart: above ? 0.6 : lerp(0.3, 0.02, full),
    thinEnd: lerp(0.24, 1, full),
    fade: above ? ABOVE.fade : 0,
    yields: above,
    key: UP,
    pace: 0.05,
    grain: 0.36,
    curl: 2.5,
    wisp: lerp(5.4, 2.6, full),
    tone: CLOUD.gas,
    footTone: CLOUD.gasFoot,
    ashTone: CLOUD.ash,
    dustTone: CLOUD.dust,
    ash: above ? ABOVE.ash : { amount: 0.0036 * full, fromM: 150, reachM: 620, wideM: 60 },
    dust: { amount: above ? 0 : full, fromM: 115, reachM: 900, highM: 180, wideM: 180 },
  };
}

function columnShape(id: ColumnId, look: LookId, grown: number): CloudShape {
  const { topM, umbrellaRadius } = COLUMNS[id];
  const top = topM * COLUMN.over * lerp(COLUMN.low, 1, smoothstep(grown, 0, COLUMN.risen));
  const settled = smoothstep(grown, COLUMN.spreads, 1);
  const { footM, widening, seed } = BUILD[id];
  const [east, south] = COLUMN.at[look];
  const head = footM + widening * top;
  return {
    from: [east, 0, south],
    foot: [0, 0],
    span: [0, 0],
    startM: footM,
    topM: top,
    growth: widening,
    bend: COLUMN.lean,
    seed,
    cap: {
      atM: top * COLUMN.capAt,
      thickM: lerp(head, topM * UMBRELLA_SHARE * COLUMN.thick, settled),
      spreadM: lerp(head, toMetres(umbrellaRadius), settled),
      settled,
    },
  };
}

function pointAlong({ from, topM, bend }: CloudShape, { x, y }: Vector2, share: number): Point {
  const lee = bend * topM * share ** 1.5;
  return [toUnits(from[0] + x * lee), toUnits(from[1] + topM * share), toUnits(from[2] + y * lee)];
}

const COLUMN_LOOK: CloudLook = {
  amount: 1,
  density: 16,
  thinStart: 1,
  thinEnd: 1,
  fade: 0,
  yields: false,
  key: UP,
  pace: 0.035,
  grain: 0.14,
  curl: 2.7,
  wisp: 2.7,
  tone: CLOUD.column,
  footTone: CLOUD.columnFoot,
  ashTone: CLOUD.ash,
  dustTone: CLOUD.dust,
  ash: NO_ASH,
  dust: NO_DUST,
};

function columnLook({ sun, look }: AssemblyState): CloudLook {
  const [x, y, z] = sun.direction;
  const turn = look === 'cut' ? 0 : toRadians(COLUMN.turnDeg);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const level = Math.sqrt(1 - Math.max(y, COLUMN.least) ** 2) / Math.hypot(x, z);
  const key: Direction = [
    (x * cos - z * sin) * level,
    Math.max(y, COLUMN.least),
    (x * sin + z * cos) * level,
  ];
  return { ...COLUMN_LOOK, key };
}

const HIDDEN: CloudLook = { ...COLUMN_LOOK, amount: 0 };

export function buildPlume(context: PartContext): Plume {
  const cloud = buildCloud(context);
  const growth = new Easing(FADE_S.column, context.stillness);
  const { anchors } = context;
  const label = anchorAt(cloud.mesh, ...LABEL.upright);
  const columnLabel = anchorAt(cloud.mesh, 0, 0, 0);
  anchors.set('plume', label);
  COLUMN_IDS.forEach((id) => anchors.set(id, anchorAt(columnLabel, 0, 0, 0)));
  let state: AssemblyState | null = null;
  const place = () => {
    if (!state) return;
    const { column, show, plume } = state;
    if (column) cloud.show(columnShape(column, state.look, growth.value), columnLook(state));
    else if (show.cloud) cloud.show(plumeShape(state), plumeLook(state));
    else cloud.show(plumeShape(state), HIDDEN);
    label.visible = column === null && plume.strength > HAZE;
    columnLabel.visible = column !== null;
  };
  const placeLabels = (next: AssemblyState) => {
    const way: Vector2 = context.air.uniforms.uWay.value;
    label.position.set(
      ...(isAbove(next) ? pointAlong(plumeShape(next), way, LABEL.leaning) : LABEL.upright),
    );
    if (!next.column) return;
    const grown = columnShape(next.column, next.look, 1);
    columnLabel.position.set(...pointAlong(grown, way, LABEL.column));
  };
  return {
    cloud,
    mesh: cloud.mesh,
    setState(next) {
      if (next.column && next.column !== state?.column && state) growth.restart();
      else if (!state) growth.aim(1);
      state = next;
      place();
      placeLabels(next);
    },
    update(deltaSeconds) {
      if (!growth.advance(deltaSeconds)) return cloud.isUnfinished();
      if (state?.column) place();
      return true;
    },
  };
}
