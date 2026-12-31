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
  Vector3,
} from 'three';
import type { ShaderMaterial } from 'three';
import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import { FLOOR_SAMPLES_M, LAYERS, METRE, TALLEST_M } from '../constants';
import {
  BODY_FRAGMENT,
  BODY_VERTEX,
  CLOT_FRAGMENT,
  CLOT_VERTEX,
  DOME_FRAGMENT,
  DOME_VERTEX,
  HALO_FRAGMENT,
  HALO_VERTEX,
  SPARK_VERTEX,
} from '../shaders/fountainShader';
import type { Point } from './air';
import { createLens, shaded, unpicked } from './context';
import type { EffectContext, GroundAt, Shading } from './context';

export interface FountainSite {
  readonly at: Point;
  readonly seed: number;
  readonly groundAt: GroundAt;
  readonly lean?: readonly [east: number, south: number];
}

export interface FountainState {
  readonly heightM: number;
  readonly heat?: number;
}

export interface Fountain {
  readonly root: Group;
  set(state: FountainState): void;
}

const CLOTS = { software: 9000, full: 46000 } as const;
const SPARKS = { software: 1200, full: 6000 } as const;
const VENT_M = { low: 24, high: 20 } as const;
const FOOT_M = { low: 30, high: 66 } as const;
const BODY_ROWS = 10;
const SWING = 0.13;
const FULL_CROWD_PX = 260;
const FEWEST = 0.22;
const DOME = { mostM: 20, fromM: 40, goneM: 200, rings: 22, sides: 72 } as const;
const HALO_SIDES = 24;

function clots(count: number, seed: number): BufferGeometry {
  const random = seededRandom(seed);
  const places = new Float32Array(count * 3);
  for (let clot = 0; clot < count; clot += 1) places.set([clot, random(), random()], clot * 3);
  return new BufferGeometry().setAttribute('position', new BufferAttribute(places, 3));
}

function sparks(count: number, { at, seed, groundAt }: FountainSite): BufferGeometry {
  const random = seededRandom(seed);
  const places = new Float32Array(count * 3);
  const floors = new Float32Array(count * 2);
  for (let spark = 0; spark < count; spark += 1) {
    const turn = random() * FULL_TURN;
    places.set([spark, random(), turn], spark * 3);
    floors.set(
      FLOOR_SAMPLES_M.map(
        (far) => groundAt(at[0] + Math.cos(turn) * far, at[2] + Math.sin(turn) * far) - at[1],
      ),
      spark * 2,
    );
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(places, 3))
    .setAttribute('floors', new BufferAttribute(floors, 2));
}

export function buildFountain(context: EffectContext, group: string, site: FountainSite): Fountain {
  const { at, seed, lean = [0, 0] } = site;
  const { software, tracker } = context;
  const root = new Group();
  root.position.set(at[0] * METRE, at[1] * METRE, at[2] * METRE);
  const lens = createLens();
  const from = new Vector3();
  const uHeight = { value: 0 };
  const uFoot = { value: 1 };
  const uVent = { value: 1 };
  const uHeat = { value: 0 };
  const uDome = { value: 0 };
  const uPower = { value: 0 };
  const uniforms = {
    uHeight,
    uFoot,
    uVent,
    uHeat,
    uDome,
    uPower,
    uSwing: { value: SWING },
    uSeed: { value: seed },
    uLean: { value: lean },
    uView: lens.uView,
    uPixel: lens.uPixel,
  };
  const material = (shading: Shading): ShaderMaterial => shaded(context, group, uniforms, shading);
  const torn = { alphaToCoverage: !software } as const;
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
      const away = root.position.distanceTo(from.setFromMatrixPosition(camera.matrixWorld));
      const tall = (uHeight.value * METRE * lens.uPixel.value) / away;
      geometry.setDrawRange(0, Math.ceil(count * clamp(tall / FULL_CROWD_PX, FEWEST, 1)));
    };
    return points;
  };
  const count = software ? 'software' : 'full';
  const body = unpicked(
    new Mesh(
      tracker.track(new PlaneGeometry(2, 1, 1, BODY_ROWS).translate(0, 0.5, 0)),
      material({
        vertexShader: BODY_VERTEX,
        fragmentShader: BODY_FRAGMENT,
        side: DoubleSide,
        ...torn,
      }),
    ),
  );
  const dome = unpicked(
    new Mesh(
      tracker.track(new RingGeometry(0, 1, DOME.sides, DOME.rings).rotateX(-Math.PI / 2)),
      material({ vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT }),
    ),
  );
  const halo = unpicked(
    new Mesh(
      tracker.track(new CircleGeometry(1, HALO_SIDES)),
      material({
        vertexShader: HALO_VERTEX,
        fragmentShader: HALO_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    ),
  );
  halo.renderOrder = LAYERS.halo;
  root.add(
    pointsOf(clots(CLOTS[count], seed), CLOT_VERTEX),
    pointsOf(sparks(SPARKS[count], site), SPARK_VERTEX),
    body,
    dome,
    halo,
  );
  return {
    root,
    set({ heightM, heat = 0 }) {
      const share = clamp(heightM / TALLEST_M, 0, 1);
      root.visible = heightM > 0;
      uHeight.value = heightM;
      uFoot.value = lerp(FOOT_M.low, FOOT_M.high, Math.sqrt(share));
      uVent.value = lerp(VENT_M.low, VENT_M.high, share);
      uDome.value =
        Math.min(heightM, DOME.mostM) * (1 - smoothstep(heightM, DOME.fromM, DOME.goneM));
      dome.visible = uDome.value > 0;
      uPower.value = smoothstep(heightM, 0, TALLEST_M / 2);
      uHeat.value = heat;
    },
  };
}
