import { CylinderGeometry, FrontSide } from 'three';
import type { Scene, Vector3 } from 'three';
import { seededRandom } from '@core/random';
import { PROBE_IDS } from '../../../ids';
import { FELT_S, PROBES, tailAt } from '../../../model';
import { fieldToStage } from '../../stage';
import { LAYERS } from '../constants';
import { GLOWING, drawn, instancedOf, level, quad, shaded } from '../context';
import type { FieldContext, Uniforms } from '../context';
import {
  BODY_FRAGMENT,
  BODY_VERTEX,
  BOOM_FRAGMENT,
  BOOM_VERTEX,
  JET_FRAGMENT,
  MARK_FRAGMENT,
  MARK_VERTEX,
  SPARK_FRAGMENT,
  SPARK_VERTEX,
  jetVertex,
} from '../shaders/snap';
import type { JetPath } from '../shaders/snap';

const JETS = { full: 620, small: 380, seed: 22, homeward: 0.62 } as const;
const JET_ENDS_S = 300;
const DRUM = { radius: 0.5, high: 0.62, sides: 8 } as const;
const DRUM_RE = 0.4;
const BOOMS = [
  [1.55, 0, 0.35],
  [-1.55, 0, -0.35],
  [-0.35, 0, 1.55],
  [0.35, 0, -1.55],
  [0, 0.95, 0],
  [0, -0.95, 0],
] as const;

function boomsAt(place: Vector3): number[] {
  return BOOMS.flatMap(() => [...place]);
}

function jetPath(): JetPath {
  const front = (seconds: number) => tailAt(0, seconds, true).jetRe;
  const away = (seconds: number) => tailAt(0, seconds, true).plasmoidRe;
  return {
    start: front(0),
    turns: front(FELT_S.p3),
    turnsAt: FELT_S.p3,
    ends: front(JET_ENDS_S),
    endsAt: JET_ENDS_S,
    awayPerSecond: away(1) - away(0),
  };
}

export interface Snap {
  showCraft(share: number): void;
  setTime(seconds: number, squeeze: number): void;
}

export function buildSnap(context: FieldContext, scene: Scene, uKnot: Uniforms[string]): Snap {
  const uniforms = { uKnot, uSeconds: level(), uSquare: level(1) };
  const random = seededRandom(JETS.seed);
  const count = context.small ? JETS.small : JETS.full;
  const seeds = Array.from({ length: count * 4 }, () => random());
  const ways = Array.from({ length: count }, (_, at) => (at < count * JETS.homeward ? -1 : 1));
  const jets = instancedOf(quad(), { aSeed: [4, seeds], aWay: [1, ways] });
  const flying = shaded(context, uniforms, {
    vertexShader: jetVertex(jetPath()),
    fragmentShader: JET_FRAGMENT,
    ...GLOWING,
  });
  scene.add(drawn(context, jets, flying, 'jet', LAYERS.jet));
  const spark = shaded(context, uniforms, {
    vertexShader: SPARK_VERTEX,
    fragmentShader: SPARK_FRAGMENT,
    ...GLOWING,
  });
  scene.add(drawn(context, quad(), spark, 'spark', LAYERS.spark));

  const places = PROBE_IDS.map((id) => {
    const [sunward, dusk, north] = PROBES[id];
    return fieldToStage([sunward, north], dusk);
  });
  const uShown = level();
  const marks = instancedOf(quad(), {
    aCraft: [4, places.flatMap((place) => [...place, 0])],
    aFelt: [1, PROBE_IDS.map((id) => (id in FELT_S ? FELT_S[id as keyof typeof FELT_S] : -1))],
  });
  const marked = shaded(
    context,
    { ...uniforms, uShown },
    { vertexShader: MARK_VERTEX, fragmentShader: MARK_FRAGMENT, ...GLOWING },
  );
  const rings = drawn(context, marks, marked, 'marks', LAYERS.craft);
  const booms = instancedOf(quad(), {
    aAt: [3, places.flatMap(boomsAt)],
    aWay: [3, places.flatMap(() => BOOMS.flat())],
  });
  const thin = shaded(
    context,
    { uSize: level(DRUM_RE), uShown },
    { vertexShader: BOOM_VERTEX, fragmentShader: BOOM_FRAGMENT, ...GLOWING },
  );
  const rods = drawn(context, booms, thin, 'booms', LAYERS.craft);
  const drum = new CylinderGeometry(DRUM.radius, DRUM.radius, DRUM.high, DRUM.sides);
  const bodies = instancedOf(drum.toNonIndexed(), {
    aAt: [3, places.flatMap((place) => [...place])],
  });
  drum.dispose();
  const body = shaded(
    context,
    { uSize: level(DRUM_RE), uShown },
    { vertexShader: BODY_VERTEX, fragmentShader: BODY_FRAGMENT, side: FrontSide, depthTest: false },
  );
  body.transparent = true;
  const craft = [rings, rods, drawn(context, bodies, body, 'craft', LAYERS.craft + 1)];
  scene.add(...craft);
  return {
    showCraft(share) {
      uShown.value = share;
      craft.forEach((mesh) => {
        mesh.visible = share > 0;
      });
    },
    setTime(seconds, squeeze) {
      uniforms.uSeconds.value = seconds;
      uniforms.uSquare.value = squeeze;
    },
  };
}
