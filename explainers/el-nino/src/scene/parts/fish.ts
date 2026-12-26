import {
  BufferAttribute,
  ConeGeometry,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FULL_TURN, clamp, lerp } from '@core/math';
import { seededRandom } from '@core/random';
import { SCHOOL } from '../../model/layout';
import { UNITS_PER_LAYER_METRE, xToLon } from '../../model/scale';
import { surfaceYAt } from '../drawnOcean';
import type { DrawnOcean } from '../drawnOcean';
import { FINISHES } from '../finishes';
import type { PartContext } from './context';

const COUNT = { full: 120, software: 60 } as const;
const SEED = 77;
const FISH = { length: 0.076, tall: 0.29, thick: 0.17 } as const;
const RING = { least: 0.12, tall: 0.3, deep: 0.15, before: 0.19, width: 0.86 } as const;
const TURN_SPEED = 0.55;
const OUTER_FROM = 0.45;
const LEAST_COVER = 0.26;
const WEST_OF_THE_ARROWS = 0.4;
const UP = new Vector3(0, 1, 0);

interface Fish {
  readonly turn: number;
  readonly reach: number;
  readonly lift: number;
  readonly size: number;
  readonly wag: number;
}

export interface School {
  readonly mesh: InstancedMesh;
  readonly middle: Vector3;
  set(ocean: DrawnOcean, clock: number, share: number): void;
}

function fishGeometry(): BufferGeometry {
  const { length, tall, thick } = FISH;
  const body = new SphereGeometry(length, 10, 6).scale(1, tall, thick);
  const tail = new ConeGeometry(length * 0.34, length * 0.62, 4)
    .rotateZ(-Math.PI / 2)
    .scale(1, 1, 0.12)
    .translate(-length * 1.12, 0, 0);
  const merged = mergeGeometries([body, tail]);
  body.dispose();
  tail.dispose();
  const position = merged.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) {
    const back = clamp(position.getY(index) / (length * tall) + 0.45, 0, 1);
    colors.set([lerp(1, 0.1, back), lerp(1, 0.25, back), lerp(1, 0.4, back)], index * 3);
  }
  merged.setAttribute('color', new BufferAttribute(colors, 3));
  return merged;
}

function schoolOf(count: number): Fish[] {
  const random = seededRandom(SEED);
  return Array.from({ length: count }, (_, index) => ({
    turn: index * FULL_TURN * 0.381966 + random() * 0.4,
    reach: lerp(RING.least, 1, Math.sqrt((index + random()) / count)),
    lift: (random() + random() - 1) * RING.tall,
    size: 0.72 + 0.56 * random(),
    wag: random() * FULL_TURN,
  }));
}

export function buildSchool(context: PartContext): School {
  const fish = schoolOf(COUNT[context.software ? 'software' : 'full']);
  const mesh = new InstancedMesh(
    context.tracker.track(fishGeometry()),
    context.materials.get('anchoveta', FINISHES.fish),
    fish.length,
  );
  context.tracker.track(mesh);
  mesh.frustumCulled = false;
  const lonE = xToLon(SCHOOL.x);
  const middle = new Vector3(SCHOOL.x - WEST_OF_THE_ARROWS, 0, SCHOOL.z + RING.before);
  const matrix = new Matrix4();
  const place = new Vector3();
  const heading = new Quaternion();
  const scale = new Vector3();
  return {
    mesh,
    middle,
    set(ocean, clock, share) {
      const { fishAmount, fishDepthM, fishSouth } = ocean;
      const depth = Math.max(fishDepthM * UNITS_PER_LAYER_METRE, LEAST_COVER);
      middle.y = surfaceYAt(ocean, lonE) - depth;
      const shown = fishAmount * fish.length;
      fish.forEach(({ turn, reach, lift, size, wag }, index) => {
        const at = turn + clock * TURN_SPEED * (1.25 - 0.4 * reach);
        const outer = clamp((reach - OUTER_FROM) / (1 - OUTER_FROM), 0, 1) * fishSouth;
        place.set(
          middle.x + Math.cos(at) * reach * SCHOOL.halfWidth * RING.width,
          middle.y + lift * Math.sqrt(1.02 - reach * reach) + 0.02 * Math.sin(clock * 0.9 + wag),
          middle.z + Math.sin(at) * RING.deep * reach + outer * SCHOOL.southward,
        );
        const yaw = Math.atan2(-Math.cos(at) * RING.deep, -Math.sin(at) * SCHOOL.halfWidth);
        heading.setFromAxisAngle(UP, yaw + 0.16 * Math.sin(clock * 9 + wag));
        const kept = clamp(shown - index, 0, 1) * share * (1 - 0.7 * outer);
        scale.setScalar(Math.max(size * kept, 0.0001));
        mesh.setMatrixAt(index, matrix.compose(place, heading, scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
