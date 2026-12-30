import {
  CircleGeometry,
  Color,
  DoubleSide,
  FrontSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector2,
} from 'three';
import type { Group, IUniform, Texture } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { MONTH_IDS } from '../../../ids';
import type { MonthId, Vec3 } from '../../../ids';
import {
  EARTH_KM,
  EVENTS,
  MOON_DISTANCE_SHRINK,
  MOON_RADIUS,
  TILT_TOP,
  pathHeight,
} from '../../../model';
import { SPACE } from '../../../theme';
import { LAYERS } from '../constants';
import { BRIGHTEST, COVERING, GLOWING, level, shaded, unpicked } from '../context';
import type { SpaceContext, Uniforms } from '../context';
import { GHOST_FRAGMENT, GHOST_VERTEX } from '../shaders/ghosts';
import { LINE_FRAGMENT, LINE_VERTEX, PLANE_FRAGMENT, PLANE_VERTEX } from '../shaders/lines';
import { geometryOf, stripIndex } from './strip';

const LINE_STEPS = 256;
const GOLDEN = ['feb6', 'aug2'] as const;
const PLANE_SIDES = 48;
const PLANE_REACH = 1.35;
const LINE_PIXELS = { ring: 0.85, level: 0.5, sun: 0.75 } as const;
const LINE_POWER = { ring: 1.6, level: 0.17 } as const;
const SUN_LINE = { from: 15, to: 0.9, label: 3.6 } as const;
const SUN_GLOW = { size: 30, opacity: 0.32 } as const;
const GOLD = '#ffa92b';
const GOLD_GLOW = { size: 1.5, opacity: 0.4 } as const;
const GHOST_SEGMENTS = [28, 18] as const;
const GHOST_POWER = { hit: 0.95, miss: 0.6 } as const;
const ORBIT_LABEL = { turn: Math.PI * 0.3, step: Math.PI * 0.02, highest: TILT_TOP * 0.4 } as const;
const ORBIT_LABEL_STEPS = { back: 4, ahead: 22 } as const;
const ORBIT_LABEL_TURNS = Array.from(
  { length: ORBIT_LABEL_STEPS.back + ORBIT_LABEL_STEPS.ahead + 1 },
  (_, at) => at - ORBIT_LABEL_STEPS.back,
)
  .sort((a, b) => Math.abs(a) - Math.abs(b))
  .map((steps) => ORBIT_LABEL.turn + steps * ORBIT_LABEL.step);

function orbitLabelTurn(node: number): number {
  const offLevel = (turn: number) => Math.abs(pathHeight(turn, node));
  return (
    ORBIT_LABEL_TURNS.find((turn) => offLevel(turn) <= ORBIT_LABEL.highest) ??
    ORBIT_LABEL_TURNS.reduce((best, turn) => (offLevel(turn) < offLevel(best) ? turn : best))
  );
}

function ghostPlace(id: MonthId): Vec3 {
  const { missKm, moonKm } = EVENTS[id];
  return [0, missKm / EARTH_KM, moonKm / EARTH_KM / MOON_DISTANCE_SHRINK];
}

function buildLine(
  context: SpaceContext,
  shade: Uniforms,
  tone: string,
  pixels: number,
  defines: Record<string, number>,
) {
  const steps = Array.from({ length: LINE_STEPS + 1 }, (_, step) => step / LINE_STEPS);
  const geometry = geometryOf(
    {
      position: [3, steps.flatMap(() => [0, 0, 0, 0, 0, 0])],
      aAlong: [1, steps.flatMap((step) => [step, step])],
      aSide: [1, steps.flatMap(() => [-1, 1])],
    },
    stripIndex(steps.length),
  );
  const uniforms = {
    ...shade,
    uPath: { value: new Vector2() },
    uTone: { value: new Color(tone) },
    uPower: level(1),
    uWide: level(pixels),
    uView: { value: new Vector2(1, 1) },
    uDots: level(1),
  };
  const material = shaded(context, UNDIMMED_GROUP, uniforms, {
    vertexShader: LINE_VERTEX,
    fragmentShader: LINE_FRAGMENT,
    defines,
    ...BRIGHTEST,
    side: DoubleSide,
  });
  const mesh = unpicked(new Mesh(context.tracker.track(geometry), material), LAYERS.lines);
  mesh.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(uniforms.uView.value);
    uniforms.uDots.value = renderer.getPixelRatio();
  };
  return { mesh, path: uniforms.uPath.value, power: uniforms.uPower };
}

function buildGlow(
  context: SpaceContext,
  color: string,
  { size, opacity }: typeof SUN_GLOW | typeof GOLD_GLOW,
) {
  const material = new MeshBasicMaterial({
    map: context.textures.glow,
    color,
    opacity,
    toneMapped: false,
    side: DoubleSide,
    ...GLOWING,
  });
  const plane = context.tracker.track(new PlaneGeometry(size, size));
  const glow = unpicked(
    new Mesh(plane, registered(context, UNDIMMED_GROUP, material)),
    LAYERS.lines,
  );
  glow.onBeforeRender = (_renderer, _scene, camera) => {
    glow.quaternion.copy(camera.quaternion);
    glow.updateMatrixWorld();
    glow.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, glow.matrixWorld);
  };
  return glow;
}

function buildPlane(context: SpaceContext, shade: Uniforms) {
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { ...shade, uTone: { value: new Color(SPACE.sunLine) } },
    { vertexShader: PLANE_VERTEX, fragmentShader: PLANE_FRAGMENT, side: DoubleSide, ...GLOWING },
  );
  const disc = context.tracker.track(new CircleGeometry(1, PLANE_SIDES));
  const mesh = unpicked(new Mesh(disc, material), LAYERS.lines);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function buildGhosts(context: SpaceContext, uColour: IUniform<Texture>) {
  const geometry = context.tracker.track(new SphereGeometry(MOON_RADIUS, ...GHOST_SEGMENTS));
  const tones = new InstancedBufferAttribute(new Float32Array(MONTH_IDS.length * 4), 4);
  geometry.setAttribute('aTone', tones);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uColour },
    { vertexShader: GHOST_VERTEX, fragmentShader: GHOST_FRAGMENT, ...COVERING, side: FrontSide },
  );
  const ghosts = context.tracker.track(new InstancedMesh(geometry, material, MONTH_IDS.length));
  ghosts.name = 'ghosts';
  MONTH_IDS.forEach((id, at) => {
    ghosts.setMatrixAt(at, new Matrix4().makeTranslation(...ghostPlace(id)));
  });
  return { ghosts: unpicked(ghosts, LAYERS.ghosts), tones };
}

export interface Months {
  readonly group: Group;
  choose(chosen: MonthId | null): void;
  bend(away: number, node: number, power: number): void;
}

export function buildMonths(
  context: SpaceContext,
  root: Group,
  moonColour: IUniform<Texture>,
  shade: Uniforms,
): Months {
  const group = namedGroup('months', root);
  const ring = buildLine(context, shade, SPACE.orbit, LINE_PIXELS.ring, {});
  const sunLine = buildLine(context, shade, SPACE.sunLine, LINE_PIXELS.sun, { STRAIGHT: 1 });
  sunLine.path.set(SUN_LINE.from, SUN_LINE.to);
  const flat = buildLine(context, shade, SPACE.sunLine, LINE_PIXELS.level, { LEVEL: 1 });
  flat.power.value = LINE_POWER.level;
  const plane = buildPlane(context, shade);
  const sun = buildGlow(context, SPACE.sunLine, SUN_GLOW);
  sun.position.z = SUN_LINE.from;
  const { ghosts, tones } = buildGhosts(context, moonColour);
  const halos = GOLDEN.map((id) => {
    const halo = buildGlow(context, GOLD, GOLD_GLOW);
    halo.position.set(...ghostPlace(id));
    return halo;
  });
  group.add(plane, sun, ...halos, ghosts, sunLine.mesh, flat.mesh, ring.mesh);
  const golden = {
    feb6: anchorAt(group, ...ghostPlace('feb6')),
    aug2: anchorAt(group, ...ghostPlace('aug2')),
  };
  const orbit = anchorAt(group, 0, 0, 0);
  context.anchors.set('moonFebruary', golden.feb6);
  context.anchors.set('moonAugust', golden.aug2);
  context.anchors.set('orbit', orbit);
  context.anchors.set('sunLine', anchorAt(group, 0, 0, SUN_LINE.label));
  return {
    group,
    choose(chosen) {
      MONTH_IDS.forEach((id, at) => {
        const isHit = id in golden;
        const { r, g, b } = new Color(isHit ? GOLD : SPACE.ghost);
        const power = isHit ? GHOST_POWER.hit : GHOST_POWER.miss;
        tones.setXYZW(at, r, g, b, id === chosen ? 0 : power);
      });
      tones.needsUpdate = true;
      GOLDEN.forEach((id, at) => {
        golden[id].visible = halos[at].visible = chosen !== id;
      });
    },
    bend(away, node, power) {
      ring.path.set(away, node);
      flat.path.set(away, 0);
      plane.scale.setScalar(away * PLANE_REACH);
      ring.power.value = power * LINE_POWER.ring;
      ring.mesh.visible = power > 0;
      orbit.visible = ring.mesh.visible;
      const turn = orbitLabelTurn(node);
      orbit.position.set(away * Math.sin(turn), pathHeight(turn, node), away * Math.cos(turn));
    },
  };
}
