import { DoubleSide, Vector3 } from 'three';
import type { Mesh, Object3D } from 'three';
import { FULL_TURN, clamp } from '@core/math';
import { STRUCTURE_GROUP, UNDIMMED_GROUP } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import type { GroundReading, GroundView, LocalLook, PartId } from '../../ids';
import { STANDPOINT } from '../../model';
import { FLOOR } from '../framing';
import type { StraitGrid } from '../geometry/straitData';
import { azel } from '../stage';
import type { GroundWorld, WorldResources } from '../worlds';
import {
  CLOCK_WRAP_S,
  CORONA,
  CREST_CELL_M,
  DOME_M,
  DRAWN_SUN,
  FLOOR_M,
  GLASSES_S,
  ISLAND_COLUMNS,
  LAMP,
  LAYERS,
  SWAY,
  TERRACE,
} from './constants';
import { noiseTile } from './geometry/noise';
import { farLand, island } from './geometry/relief';
import { groundUniforms, light } from './lighting';
import { BOATS, boatPlace } from './parts/boats';
import { drawn, shaded } from './parts/context';
import type { GroundContext } from './parts/context';
import { lighthouse } from './parts/lighthouse';
import { buildLights, flashAt } from './parts/lights';
import { buildSkyMaps, coveringTriangle } from './parts/skyMaps';
import { ballAround, floorGeometry, foreground, shadowRods } from './parts/terrace';
import { DOME_FRAGMENT, DOME_VERTEX } from './shaders/dome';
import { FLOOR_FRAGMENT, FLOOR_VERTEX } from './shaders/floor';
import { TOWER_AT } from './shaders/shade';
import { SOLID_FRAGMENT, SOLID_VERTEX } from './shaders/solid';
import { TERRAIN_FRAGMENT, TERRAIN_VERTEX } from './shaders/terrain';

const SKY_PARTS = ['venus', 'mercury', 'jupiter', 'saturn', 'sirius'] as const;
const FAR_LABEL_M = 20_000;
const LIGHTHOUSE_LABEL_M = 22;
const FAR_LABELS = {
  morocco: [123, 2.1],
  spain: [62, 0.75],
  glow: [94, 4],
} as const satisfies Partial<Record<PartId, readonly [azimuthDeg: number, altitudeDeg: number]>>;
const EYE = new Vector3(0, STANDPOINT.eyeM, 0);
const UP = new Vector3(0, 1, 0);
const LEAST_APART = 1e-3;
const SUN_LABEL_AT = { small: 1.9, full: 1.25 } as const;

function towards(azimuthDeg: number, altitudeDeg: number, away = FAR_LABEL_M): Vector3 {
  return azel(azimuthDeg, altitudeDeg).multiplyScalar(away).add(EYE);
}

function* buildOutside(context: GroundContext, strait: StraitGrid): Steps<Mesh[]> {
  const { noise, small, software } = context;
  const plain = small || software;
  const terrain = {
    vertexShader: TERRAIN_VERTEX,
    fragmentShader: TERRAIN_FRAGMENT,
    side: DoubleSide,
  } as const;
  const far = shaded(context, UNDIMMED_GROUP, { ...terrain, defines: { FAR: 1 } });
  const land = drawn(context, 'land', yield* farLand(strait, plain ? 2 : 1), far, LAYERS.land);
  yield;
  const columns = plain ? ISLAND_COLUMNS.plain : ISLAND_COLUMNS.full;
  const near = shaded(context, UNDIMMED_GROUP, terrain);
  const shore = drawn(context, 'island', yield* island(noise, columns), near, LAYERS.island);
  yield;
  const solid = {
    vertexShader: SOLID_VERTEX,
    fragmentShader: SOLID_FRAGMENT,
    side: DoubleSide,
  } as const;
  const plaster = shaded(context, 'lighthouse', solid);
  const tower = drawn(context, 'lighthouse', yield* lighthouse(), plaster, LAYERS.solids);
  yield;
  const structure = shaded(context, STRUCTURE_GROUP, solid);
  const things = yield* foreground(noise, strait);
  const terrace = drawn(context, 'terrace', things, structure, LAYERS.solids);
  yield;
  const boats = BOATS.map((boat) => {
    const mesh = drawn(context, 'boat', boat.geometry(), structure, LAYERS.solids);
    mesh.position.set(...boatPlace(boat));
    mesh.rotation.set(0, boat.turn, 0, 'YXZ');
    return mesh;
  });
  yield;
  const rods = shadowRods();
  const slabs = shaded(
    context,
    UNDIMMED_GROUP,
    {
      vertexShader: FLOOR_VERTEX,
      fragmentShader: FLOOR_FRAGMENT,
      defines: { RODS: rods.length / 2, CELL: plain ? CREST_CELL_M.plain : CREST_CELL_M.full },
    },
    { uRods: { value: rods }, uAmong: { value: ballAround(rods) } },
  );
  const floor = drawn(context, 'floor', floorGeometry(), slabs, LAYERS.floor);
  floor.position.y = FLOOR_M;
  floor.rotation.y = TERRACE.turn;
  return [land, shore, tower, terrace, floor, ...boats];
}

function besideTheSun(
  { azimuthDeg, altitudeDeg, offset, separation }: LocalLook,
  away: number,
): Vector3 {
  const sun = azel(azimuthDeg, altitudeDeg);
  const right = new Vector3().crossVectors(sun, UP).normalize();
  const up = new Vector3().crossVectors(right, sun);
  const reach = (-away * DRAWN_SUN) / Math.max(separation, LEAST_APART);
  return sun.addScaledVector(right, offset[0] * reach).addScaledVector(up, offset[1] * reach);
}

function placeAnchors(root: Object3D, parent: Object3D): Map<PartId, Object3D> {
  const anchors = new Map<PartId, Object3D>();
  const mark = (part: PartId, { x, y, z }: Vector3) => anchors.set(part, anchorAt(parent, x, y, z));
  const [x, y, z] = TOWER_AT;
  mark('lighthouse', new Vector3(x, y + LIGHTHOUSE_LABEL_M, z));
  mark('morocco', towards(...FAR_LABELS.morocco));
  mark('spain', towards(...FAR_LABELS.spain));
  mark('glow', towards(...FAR_LABELS.glow));
  mark('crescents', azel(FLOOR.azimuthDeg, 0).multiplyScalar(FLOOR.awayM).setY(FLOOR_M));
  anchors.set('groundSun', anchorAt(root, 0, EYE.y, 0));
  SKY_PARTS.forEach((part) => mark(part, EYE));
  return anchors;
}

export function* composeGround(
  { renderer, materials, software, small, stillness }: WorldResources,
  first: GroundReading,
  firstView: GroundView,
  strait: StraitGrid,
): Steps<GroundWorld> {
  const tracker = new ResourceTracker();
  const uniforms = groundUniforms();
  const noise = yield* noiseTile();
  uniforms.uNoise.value = tracker.track(noise.texture);
  const context: GroundContext = { materials, tracker, uniforms, noise, small, software };
  const maps = buildSkyMaps(context, renderer);
  const root = namedGroup('ground');
  const outside = namedGroup('outside', root);
  const sky = shaded(context, UNDIMMED_GROUP, {
    vertexShader: DOME_VERTEX,
    fragmentShader: DOME_FRAGMENT,
    defines: { CORONA },
    depthWrite: false,
  });
  const dome = drawn(context, 'dome', coveringTriangle(), sky, LAYERS.dome);
  root.add(dome);
  yield;
  const meshes = yield* buildOutside(context, strait);
  const boats = meshes.filter(({ name }) => name === 'boat');
  const lights = buildLights(context);
  outside.add(...meshes, lights.points);
  [dome, ...meshes].forEach((mesh) => {
    mesh.onBeforeRender = () => maps.draw();
  });
  const anchors = placeAnchors(root, outside);
  yield;

  const ambient = !stillness && !software;
  const sunLabelAt = small ? SUN_LABEL_AT.small : SUN_LABEL_AT.full;
  let worn = first.glasses ? 1 : 0;
  let wanted = worn;
  let seconds = 0;
  const wear = (share: number) => {
    worn = share;
    uniforms.uGlasses.value = worn;
    outside.visible = worn < 1;
  };
  const setState = (reading: GroundReading, view: GroundView) => {
    const { look, bodies } = reading;
    light(uniforms, reading, view);
    maps.spoil();
    lights.setBodies(bodies);
    anchors
      .get('groundSun')
      ?.position.copy(besideTheSun(look, sunLabelAt).multiplyScalar(DOME_M).add(EYE));
    bodies.forEach(({ id, azimuthDeg, altitudeDeg }) => {
      const part = SKY_PARTS.find((each) => each === id);
      if (part) anchors.get(part)?.position.copy(towards(azimuthDeg, altitudeDeg, DOME_M));
    });
    uniforms.uFlash.value = uniforms.uLamp.value * (ambient ? flashAt(seconds) : LAMP.resting);
    wanted = reading.glasses ? 1 : 0;
    if (stillness) wear(wanted);
  };
  setState(first, firstView);
  wear(worn);
  return {
    root,
    setState,
    update(deltaSeconds) {
      const step = deltaSeconds / GLASSES_S;
      const easing = worn !== wanted;
      if (easing) wear(worn + clamp(wanted - worn, -step, step));
      if (!ambient || !outside.visible) return easing;
      seconds = (seconds + deltaSeconds) % CLOCK_WRAP_S;
      uniforms.uTime.value = seconds;
      uniforms.uFlash.value = uniforms.uLamp.value * flashAt(seconds);
      boats.forEach(({ rotation }, index) => {
        const { sway } = BOATS[index];
        rotation.x = sway * Math.sin(seconds * SWAY.rollPerS + index);
        rotation.z = sway * SWAY.pitch * Math.sin(seconds * SWAY.pitchPerS + index * FULL_TURN);
      });
      return true;
    },
    labelAnchors: () => anchors,
    warmUp(compile) {
      maps.warmUp(compile);
      [dome, ...meshes, lights.points].forEach(compile);
    },
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
