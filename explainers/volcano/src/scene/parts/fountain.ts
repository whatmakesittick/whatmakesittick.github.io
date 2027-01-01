import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  RingGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { Point, VentState } from '../../ids';
import { RIM } from '../../model';
import { LAYERS, METRE, TALLEST_M } from '../constants';
import {
  BODY_FRAGMENT,
  BODY_VERTEX,
  CINDER_VERTEX,
  CLOT_FRAGMENT,
  CLOT_VERTEX,
  DOME_FRAGMENT,
  DOME_VERTEX,
  EMBER_FRAGMENT,
  EMBER_VERTEX,
  FLAME_FRAGMENT,
  FLAME_VERTEX,
  HALO_FRAGMENT,
  HALO_VERTEX,
  JET_FRAGMENT,
  JET_VERTEX,
  MIDST_FRAGMENT,
  MIDST_VERTEX,
  SPARK_VERTEX,
} from '../shaders/fountainShader';
import { createLens, shaded, unpicked } from './context';
import type { PartContext, Quality, SceneGroup, Shading } from './context';

export interface FountainSite {
  readonly at: Point;
  readonly seed: number;
  readonly width?: number;
  readonly share?: number;
  readonly lean?: readonly [east: number, south: number];
  readonly spout?: number;
}

export interface Fountain {
  readonly root: Group;
  set(state: Pick<VentState, 'fountainM' | 'domeM' | 'flame'>, isFar?: boolean): void;
}

const CLOTS: Readonly<Record<Quality, number>> = { software: 14_000, small: 60_000, full: 200_000 };
const SPARKS: Readonly<Record<Quality, number>> = { software: 2000, small: 4000, full: 9000 };
const CINDERS: Readonly<Record<Quality, number>> = { software: 3000, small: 14_000, full: 34_000 };
const VENT_M = { low: 24, high: 26 } as const;
const FOOT_M = { low: 32, high: 98 } as const;
const SWING = 0.24;
const FULL_CROWD_PX = 260;
const FEWEST = 0.22;
const DOME = { mostM: 20, fromM: 40, goneM: 200, wideM: 62, rings: 22, sides: 72 } as const;
const HALO_SIDES = 24;
const BODY_ROWS = 12;
const SLICES = [-0.6, 0, 0.6] as const;
const JET_ROWS = 10;
const LEAST_M = 1;
const FLAME_FOOT = -0.28;
const OVER_CLOUD = LAYERS.cloud + 0.5;
const NO_OFFSET = new Vector2();
const AWAY_FROM_COLUMN = new Vector2(0.97, 0.26);

function clots(count: number, seed: number): BufferGeometry {
  const random = seededRandom(seed);
  const places = new Float32Array(count * 3);
  for (let clot = 0; clot < count; clot += 1) places.set([clot, random(), random()], clot * 3);
  return new BufferGeometry().setAttribute('position', new BufferAttribute(places, 3));
}

function sparks(count: number, seed: number): BufferGeometry {
  const random = seededRandom(seed);
  const places = new Float32Array(count * 3);
  for (let spark = 0; spark < count; spark += 1)
    places.set([spark, random(), random() * FULL_TURN], spark * 3);
  return new BufferGeometry().setAttribute('position', new BufferAttribute(places, 3));
}

function slices(): BufferGeometry {
  const sheets = SLICES.map((away) =>
    new PlaneGeometry(1, 1, 1, BODY_ROWS).translate(0.5, 0.5, away),
  );
  const whole = mergeGeometries(sheets);
  sheets.forEach((sheet) => sheet.dispose());
  return whole;
}

export function buildFountain(
  context: PartContext,
  group: SceneGroup,
  { at, seed, width = 1, share = 1, lean = [0, 0], spout }: FountainSite,
): Fountain {
  const { quality, tracker } = context;
  const lip = new Vector2(RIM.crest, 0).rotateAround(NO_OFFSET, spout ?? 0);
  const root = new Group();
  root.position.set(...at);
  const lens = createLens();
  const from = new Vector3();
  const here = new Vector3();
  const uHeight = { value: 0 };
  const uFoot = { value: 1 };
  const uVent = { value: 1 };
  const uDome = { value: 0 };
  const uPower = { value: 0 };
  const uFlame = { value: 0 };
  const uniforms = {
    uHeight,
    uFoot,
    uVent,
    uDome,
    uPower,
    uFlame,
    uLip: { value: lip },
    uDomeWide: { value: DOME.wideM * width },
    uSwing: { value: SWING },
    uSeed: { value: seed },
    uLean: { value: lean },
    uView: lens.uView,
    uPixel: lens.uPixel,
  };
  const material = (shading: Shading, extra = {}): ShaderMaterial =>
    shaded(context, group, { ...uniforms, ...extra }, shading);
  const torn = { alphaToCoverage: quality !== 'software' } as const;
  const pointsOf = (geometry: BufferGeometry, vertexShader: string): Points => {
    const points = unpicked(
      new Points(
        tracker.track(geometry),
        material({ vertexShader, fragmentShader: CLOT_FRAGMENT, ...torn }),
      ),
    );
    const { count } = geometry.getAttribute('position');
    points.onBeforeRender = (renderer, _scene, camera) => {
      lens.measure(renderer, camera);
      const away = here
        .setFromMatrixPosition(root.matrixWorld)
        .distanceTo(from.setFromMatrixPosition(camera.matrixWorld));
      const tall = (uHeight.value * METRE * lens.uPixel.value) / away;
      geometry.setDrawRange(0, Math.ceil(count * clamp(tall / FULL_CROWD_PX, FEWEST, 1)));
    };
    return points;
  };
  const glowing = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const;
  const dome = unpicked(
    new Mesh(
      tracker.track(new RingGeometry(0, 1, DOME.sides, DOME.rings).rotateX(-Math.PI / 2)),
      material({ vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT }),
    ),
  );
  const halo = unpicked(
    new Mesh(
      tracker.track(new CircleGeometry(1, HALO_SIDES)),
      material({ vertexShader: HALO_VERTEX, fragmentShader: HALO_FRAGMENT, ...glowing }),
    ),
  );
  const flame = unpicked(
    new Mesh(
      tracker.track(new PlaneGeometry(2, 1).translate(0, 0.5, 0)),
      material({ vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, ...glowing }),
    ),
  );
  const ember = unpicked(
    new Mesh(
      halo.geometry,
      material(
        { vertexShader: EMBER_VERTEX, fragmentShader: EMBER_FRAGMENT, ...glowing },
        { uOpen: { value: AWAY_FROM_COLUMN } },
      ),
    ),
  );
  ember.onBeforeRender = (renderer, _scene, camera) => lens.measure(renderer, camera);
  const body = unpicked(
    new Mesh(
      tracker.track(slices()),
      material({
        vertexShader: BODY_VERTEX,
        fragmentShader: BODY_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    ),
  );
  const midst = unpicked(
    new Mesh(
      tracker.track(new PlaneGeometry(1, 1)),
      material({
        vertexShader: MIDST_VERTEX,
        fragmentShader: MIDST_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  const torrent = unpicked(
    new Mesh(
      tracker.track(new PlaneGeometry(1, 1, 1, JET_ROWS)),
      material({
        vertexShader: JET_VERTEX,
        fragmentShader: JET_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    ),
  );
  torrent.renderOrder = LAYERS.glass;
  midst.renderOrder = LAYERS.glass;
  body.renderOrder = LAYERS.glass;
  halo.renderOrder = LAYERS.halo;
  ember.renderOrder = OVER_CLOUD;
  flame.renderOrder = LAYERS.halo;
  const jet = new Group();
  jet.add(
    pointsOf(clots(Math.round(CLOTS[quality] * share), seed), CLOT_VERTEX),
    pointsOf(sparks(Math.round(SPARKS[quality] * share), seed), SPARK_VERTEX),
    pointsOf(sparks(Math.round(CINDERS[quality] * share), seed), CINDER_VERTEX),
    midst,
    body,
    torrent,
    halo,
    ember,
  );
  flame.position.y = FLAME_FOOT;
  root.add(jet, dome, flame);
  return {
    root,
    set({ fountainM, domeM, flame: burning }, isFar = false) {
      ember.visible = isFar;
      const strength = clamp(fountainM / TALLEST_M, 0, 1);
      jet.visible = fountainM > LEAST_M;
      uHeight.value = fountainM;
      uFoot.value = lerp(FOOT_M.low, FOOT_M.high, Math.sqrt(strength)) * width;
      uVent.value = lerp(VENT_M.low, VENT_M.high, strength) * width;
      const welling =
        Math.min(fountainM, DOME.mostM) * (1 - smoothstep(fountainM, DOME.fromM, DOME.goneM));
      uDome.value = Math.max(domeM, welling);
      dome.visible = spout !== undefined && uDome.value > 0;
      uPower.value = smoothstep(fountainM, 0, TALLEST_M / 2);
      uFlame.value = burning;
      flame.visible = burning > 0;
    },
  };
}
