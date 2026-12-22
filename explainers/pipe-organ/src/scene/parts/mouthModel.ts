import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  LatheGeometry,
  PlaneGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, Group, Object3D } from 'three';
import { clamp } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { registered, meshOf } from '@core/scene/meshes';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';
import type { AssemblyState, PartId } from '../../ids';
import { MOUTH_MODEL } from '../../model/layout';
import { jetSpeed } from '../../model/wind';
import { THEME } from '../../theme';
import { AIR_GROUP } from '../constants';
import { prism, slab } from '../geometry/solids';
import type { Point } from '../geometry/solids';
import { Batch, namedGroup } from './context';
import type { PartContext, SceneUnit } from './context';
import { bodyPressure, jetSheet, outwardRings } from './shaders';

const AXIS = -0.03;
const RADIUS = 0.15;
const WALL = 0.028;
const INNER_BACK = AXIS - RADIUS;
const INNER_FRONT = AXIS + RADIUS;
const BOTTOM = -0.6;
const TOP = 0.6;
const SHOULDER = -0.37;
const LANGUID = { bottom: -0.272, top: -0.232, tip: 0.092 } as const;
const SLIT_X = 0.106;
const LIP_TIP = -0.012;
const LIP_ROOT = 0.11;
const TOE = { outer: 0.05, inner: 0.022 } as const;
const CUT_Z = [-0.016, 0] as const;
const JET_REACH = 1.55;
const SPEED_SHARE = 0.012;
const FOOT_POINTS = 70;
const PUFF_POINTS = 48;
const PHASE_RATE = 10;

const PROFILES = {
  footBack: [
    [AXIS - TOE.outer, BOTTOM],
    [INNER_BACK - WALL, SHOULDER],
    [INNER_BACK - WALL, LANGUID.top],
    [INNER_BACK, LANGUID.top],
    [INNER_BACK, SHOULDER],
    [AXIS - TOE.inner, BOTTOM],
  ],
  footFront: [
    [AXIS + TOE.inner, BOTTOM],
    [INNER_FRONT, SHOULDER],
    [INNER_FRONT + WALL, SHOULDER],
    [AXIS + TOE.outer, BOTTOM],
  ],
  lowerLip: [
    [INNER_FRONT, SHOULDER],
    [0.116, -0.285],
    [0.116, LANGUID.top],
    [0.13, LANGUID.top],
    [INNER_FRONT + WALL, -0.29],
    [INNER_FRONT + WALL, SHOULDER],
  ],
  languid: [
    [INNER_BACK, LANGUID.bottom],
    [0.062, LANGUID.bottom],
    [LANGUID.tip, LANGUID.top],
    [INNER_BACK, LANGUID.top],
  ],
  upperLip: [
    [SLIT_X, LIP_TIP],
    [INNER_FRONT + WALL, LIP_ROOT * 0.75],
    [INNER_FRONT + WALL, LIP_ROOT],
    [INNER_FRONT - 0.004, LIP_ROOT],
    [SLIT_X - 0.004, LIP_TIP + 0.008],
  ],
  bodyBack: [
    [INNER_BACK - WALL, LANGUID.top],
    [INNER_BACK, LANGUID.top],
    [INNER_BACK, TOP],
    [INNER_BACK - WALL, TOP],
  ],
  bodyFront: [
    [INNER_FRONT - 0.004, LIP_ROOT],
    [INNER_FRONT + WALL, LIP_ROOT],
    [INNER_FRONT + WALL, TOP],
    [INNER_FRONT - 0.004, TOP],
  ],
} satisfies Record<string, Point[]>;

function halfShell(profile: readonly Point[]): BufferGeometry {
  const points = profile.map(([radius, y]) => new Vector2(radius, y));
  return new LatheGeometry(points, 36, Math.PI / 2, Math.PI).translate(AXIS, 0, 0);
}

function languidPlate(): BufferGeometry {
  const reach = LANGUID.tip - AXIS;
  const start = Math.acos(reach / RADIUS);
  const rim = Array.from({ length: 25 }, (_, index) => {
    const angle = start + ((Math.PI - start) * index) / 24;
    return [AXIS + RADIUS * Math.cos(angle), RADIUS * Math.sin(angle)] as Point;
  });
  const outline: Point[] = [[LANGUID.tip, 0], ...rim];
  return prism(outline, LANGUID.bottom, LANGUID.top).rotateX(-Math.PI / 2);
}

function walls(context: PartContext, root: Group): void {
  const cut = (profile: readonly Point[]) => prism(profile, ...CUT_Z);
  const batch = new Batch(context);
  batch.add('foot', 'cutMetal', cut(PROFILES.footBack));
  batch.add('foot', 'cutMetal', cut(PROFILES.footFront));
  batch.add(
    'foot',
    'spotted',
    halfShell([
      [TOE.outer, BOTTOM],
      [RADIUS + WALL, SHOULDER],
      [RADIUS + WALL, LANGUID.top],
    ]),
  );
  batch.add('lowerLip', 'cutSlider', cut(PROFILES.lowerLip));
  batch.add('languid', 'cutSlider', cut(PROFILES.languid));
  batch.add('languid', 'brass', languidPlate());
  batch.add('upperLip', 'cutSlider', cut(PROFILES.upperLip));
  batch.add('mouthBody', 'cutMetal', cut(PROFILES.bodyBack));
  batch.add('mouthBody', 'cutMetal', cut(PROFILES.bodyFront));
  batch.add(
    'mouthBody',
    'spotted',
    halfShell([
      [RADIUS + 0.004, LANGUID.top],
      [RADIUS + 0.004, TOP],
    ]),
  );
  [TOP, 0.34].forEach((from) =>
    batch.add(
      'mouthBody',
      'facadeLip',
      halfShell([
        [RADIUS + 0.003, from - 0.006],
        [RADIUS + WALL, from],
      ]),
    ),
  );
  batch.flush(root);

  const stand = new Batch(context);
  const [, centreY] = MOUTH_MODEL.centre;
  const floor = -centreY;
  stand.add(
    STRUCTURE_GROUP,
    'iron',
    new CylinderGeometry(0.03, 0.03, 0.1, 20).translate(AXIS, BOTTOM - 0.07, -0.04),
  );
  stand.add(
    STRUCTURE_GROUP,
    'brass',
    new CylinderGeometry(0.052, 0.052, 0.028, 24).translate(AXIS, BOTTOM - 0.02, -0.04),
  );
  stand.add(
    STRUCTURE_GROUP,
    'oak',
    slab(AXIS - 0.16, AXIS + 0.16, BOTTOM - 0.15, BOTTOM - 0.11, -0.16, 0.08),
  );
  stand.add(
    STRUCTURE_GROUP,
    'oakDark',
    slab(AXIS - 0.04, AXIS + 0.04, floor, BOTTOM - 0.15, -0.08, 0),
  );
  stand.add(
    STRUCTURE_GROUP,
    'oak',
    slab(AXIS - 0.24, AXIS + 0.24, floor, floor + 0.05, -0.25, 0.16),
  );
  stand.flush(root);
}

function footAirPoint(share: number, lane: number, target: Vector3): Vector3 {
  const y = BOTTOM - 0.06 + share * (LANGUID.top - BOTTOM + 0.06);
  const spread = clamp((y - BOTTOM) / (SHOULDER - BOTTOM), 0.1, 1);
  const centre = AXIS + lane * 0.2 * spread;
  const funnel = clamp((y - (LANGUID.bottom - 0.09)) / 0.09, 0, 1);
  return target.set(centre + (SLIT_X - centre) * funnel, y, 0.004);
}

export function buildMouthModel(context: PartContext): SceneUnit {
  const root = namedGroup('mouthModel');
  root.position.set(...MOUTH_MODEL.centre);
  walls(context, root);

  const slit = meshOf(
    context,
    new BoxGeometry(0.012, LANGUID.top - LANGUID.bottom, 0.006),
    context.materials.get('flueSlit', {
      color: THEME.wave,
      emissive: THEME.wave,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.9,
    }),
  );
  slit.position.set(SLIT_X, (LANGUID.top + LANGUID.bottom) / 2, -0.012);
  root.add(slit);

  const jetLook = registered(
    context,
    'jet',
    jetSheet({ riseM: LIP_TIP - LANGUID.top, reach: JET_REACH, spreadM: 0.044 }),
  );
  const jet = meshOf(context, new PlaneGeometry(1, 1, 3, 64).translate(0, 0.5, 0), jetLook);
  jet.position.set(SLIT_X, LANGUID.top, 0.004);
  jet.frustumCulled = false;
  jet.renderOrder = 4;

  const pressureLook = registered(context, 'mouthBody', bodyPressure());
  const pressure = meshOf(
    context,
    new PlaneGeometry(RADIUS * 2 - 0.012, TOP - LANGUID.top),
    pressureLook,
  );
  pressure.position.set(AXIS, (TOP + LANGUID.top) / 2, -0.07);
  pressure.renderOrder = 1;

  const ringLook = registered(context, 'jet', outwardRings());
  const rings = meshOf(context, new PlaneGeometry(0.9, 0.9), ringLook);
  rings.position.set(INNER_FRONT, (LANGUID.top + LIP_TIP) / 2, -0.08);
  rings.renderOrder = 1;

  const airLook = registered(context, AIR_GROUP, createPointMaterial(context.textures.dot, 0.018));
  const cloud = context.tracker.track(new PointCloud(FOOT_POINTS + PUFF_POINTS, airLook, 5));
  cloud.points.name = 'mouthAir';
  root.add(jet, pressure, rings, cloud.points);

  const anchor = (x: number, y: number, z = 0.01) => anchorAt(root, x, y, z);
  const anchors = new Map<PartId, Object3D>([
    ['foot', anchor(INNER_BACK - 0.01, -0.34)],
    ['languid', anchor(-0.09, (LANGUID.top + LANGUID.bottom) / 2)],
    ['flueSlit', anchor(SLIT_X, LANGUID.bottom + 0.005)],
    ['jet', anchor(SLIT_X, (LANGUID.top + LIP_TIP) / 2)],
    ['upperLip', anchor(INNER_FRONT + 0.014, 0.04)],
    ['lowerLip', anchor(INNER_FRONT + 0.02, -0.31)],
    ['mouthBody', anchor(INNER_BACK - 0.014, 0.32)],
  ]);

  const air = new Color(THEME.air);
  const jetTone = new Color(THEME.jet);
  const at = new Vector3();
  let fed = 0;
  let level = 0;
  let speed = 0;
  let time = 0;

  const drawAir = () => {
    for (let index = 0; index < FOOT_POINTS; index += 1) {
      const share = (index / FOOT_POINTS + time * speed) % 1;
      const lane = Math.sin(index * 7.31) * 0.5;
      footAirPoint(share, lane, at);
      cloud.setPoint(index, at.x, at.y, at.z);
      cloud.setColor(index, air.r, air.g, air.b, fed * 0.85);
    }
    for (let index = 0; index < PUFF_POINTS; index += 1) {
      const age = (index / PUFF_POINTS + time * 0.55) % 1;
      const born = (time - age / 0.55) * PHASE_RATE;
      const side = Math.sin(born - 2.4) >= 0 ? 1 : -1;
      const drift = Math.sin(index * 3.7) * 0.5;
      const curl = Math.sin(age * 7 + index) * 0.016 * age;
      const x = SLIT_X + side * (0.018 + age * 0.085 + drift * 0.03 * age) + curl;
      const y = LIP_TIP + age * 0.21 + drift * 0.02;
      const inside = side < 0 ? Math.max(x, INNER_BACK + 0.02) : x;
      cloud.setPoint(FOOT_POINTS + index, inside, y, 0.006);
      cloud.setColor(FOOT_POINTS + index, jetTone.r, jetTone.g, jetTone.b, level * (1 - age) * 0.8);
    }
    cloud.commit();
  };

  const clock = () => {
    [jetLook, pressureLook, ringLook].forEach((look) => (look.uniforms.uTime.value = time));
    drawAir();
  };

  return {
    root,
    anchors,
    setState({ mouth, station, windMm }: AssemblyState) {
      root.visible = station === 'mouth';
      fed = mouth?.fed ?? 0;
      level = mouth?.level ?? 0;
      const noise = mouth?.noise ?? 0;
      speed = jetSpeed(windMm) * SPEED_SHARE * 2;
      jetLook.uniforms.uLevel.value = level;
      jetLook.uniforms.uNoise.value = noise;
      jetLook.uniforms.uAlpha.value = fed;
      jet.visible = fed > 0;
      pressureLook.uniforms.uLevel.value = level;
      ringLook.uniforms.uLevel.value = level;
      pressure.visible = level > 0;
      rings.visible = level > 0;
      clock();
    },
    animate(seconds) {
      time = seconds;
      if (root.visible) clock();
    },
  };
}
