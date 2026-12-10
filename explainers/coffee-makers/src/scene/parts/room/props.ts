import { IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { revolve } from '../../geometry/revolve';
import type { Profile } from '../../geometry/revolve';
import type { StaticParts } from '../context';
import { hash } from '../effects/clock';
import { spanSpot } from './contactShadows';
import type { ContactSpot } from './contactShadows';
import { ROOM_LOOK } from './roomLook';

const JAR = { x: 0.69, z: -0.2, radius: 0.043, height: 0.152, sides: 32 } as const;
const GLASS = [
  0, 0, 0.04, 0, 0.043, 0.004, 0.043, 0.112, 0.037, 0.124, 0.036, 0.138, 0.033, 0.138, 0.033, 0.126,
  0.039, 0.113, 0.039, 0.006, 0, 0.006,
];
const LID = [0, 0.128, 0.0385, 0.128, 0.0395, 0.148, 0.036, 0.152, 0, 0.152];
const BEAN_CORE = [0, 0.006, 0.035, 0.006, 0.035, 0.086, 0.024, 0.094, 0, 0.097];
const BEAN_SIZE = [0.0052, 0.0036, 0.0024] as const;
const BEANS = { rows: 13, pitch: 0.0062, from: 0.012, around: 26, radius: 0.0362, back: -0.35 };
const BEAN_FINISH = { color: ROOM_LOOK.beans, roughness: 0.36, metalness: 0, envMapIntensity: 0.9 };
const FACING = new Vector3(0, 0, 1);

function profile(flat: readonly number[]): Profile {
  return Array.from({ length: flat.length / 2 }, (_, at) => [flat[at * 2], flat[at * 2 + 1]]);
}

function bean(position: Vector3, outward: Vector3, seed: number): BufferGeometry {
  const spin = new Quaternion().setFromAxisAngle(outward, hash(seed) * Math.PI);
  const rotation = spin.multiply(new Quaternion().setFromUnitVectors(FACING, outward));
  const matrix = new Matrix4().compose(position, rotation, new Vector3(...BEAN_SIZE));
  return new IcosahedronGeometry(1, 0).applyMatrix4(matrix);
}

function beans(): BufferGeometry[] {
  const found: BufferGeometry[] = [];
  for (let at = 0; at < BEANS.rows * BEANS.around; at += 1) {
    const row = Math.floor(at / BEANS.around);
    const angle = ((at + (row % 2) / 2) / BEANS.around) * Math.PI * 2;
    const outward = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const position = outward.clone().multiplyScalar(BEANS.radius);
    position.y = BEANS.from + row * BEANS.pitch;
    if (outward.z > BEANS.back) found.push(bean(position, outward, at));
  }
  return found;
}

export function addProps(parts: StaticParts): void {
  const side = { sides: JAR.sides };
  const pieces = [
    ['glass', [revolve(profile(GLASS), side)]],
    ['steel', [revolve(profile(LID), side)]],
    [BEAN_FINISH, [revolve(profile(BEAN_CORE), side), ...beans()]],
  ] as const;
  pieces.forEach(([finish, geometries]) =>
    geometries.forEach((geometry) =>
      parts.add(UNDIMMED_GROUP, finish, geometry.translate(JAR.x, 0, JAR.z), 'plain'),
    ),
  );
}

export function propSpots(): ContactSpot[] {
  const across = (centre: number) => [centre - JAR.radius, centre + JAR.radius];
  return [spanSpot(across(JAR.x), across(JAR.z), JAR.height, true)];
}
