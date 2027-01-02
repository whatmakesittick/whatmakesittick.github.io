import {
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Mesh,
  SphereGeometry,
} from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { FULL_TURN } from '@core/math';
import { FLOOR_LEVEL } from '../constants';
import { merged } from './kit';
import { litByPlasma } from './plasmaLight';
import type { PlasmaLight } from './plasmaLight';

type Spot = readonly [x: number, y: number, z: number];

const CLOTHES = {
  coat: '#e6dcc8',
  trousers: '#3f454d',
  skin: '#b98a68',
  helmet: '#d8a92b',
  boots: '#27221e',
} as const;

type Cloth = keyof typeof CLOTHES;

function coloured(geometry: BufferGeometry, cloth: Cloth): BufferGeometry {
  const { r, g, b } = new Color(CLOTHES[cloth]);
  const { count } = geometry.getAttribute('position');
  const colors = Array.from({ length: count }, () => [r, g, b]).flat();
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

function limb(radius: number, from: Spot, to: Spot): BufferGeometry {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(dx, dy, dz);
  return new CapsuleGeometry(radius, length, 5, 12)
    .rotateX(Math.asin(dz / length) * Math.sign(dy))
    .rotateZ(-Math.atan2(dx * Math.sign(dy), Math.abs(dy)))
    .translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
}

const pair = (make: (side: 1 | -1) => BufferGeometry) => [make(1), make(-1)];

function personGeometry(): BufferGeometry {
  const parts: Record<Cloth, BufferGeometry[]> = {
    coat: [
      new CylinderGeometry(0.195, 0.165, 0.56, 18, 1).scale(1, 1, 0.62).translate(0, 1.15, 0),
      new SphereGeometry(0.2, 18, 10).scale(1, 0.4, 0.62).translate(0, 1.42, 0),
      new CylinderGeometry(0.165, 0.21, 0.3, 18).scale(1, 1, 0.68).translate(0, 0.76, 0),
      ...pair((s) => limb(0.05, [s * 0.21, 1.4, 0], [s * 0.26, 1.12, -0.02])),
      ...pair((s) => limb(0.041, [s * 0.26, 1.12, -0.02], [s * 0.245, 0.88, 0.07])),
    ],
    trousers: pair((s) => limb(0.07, [s * 0.09, 0.8, 0], [s * 0.105, 0.14, s * 0.05])),
    boots: pair((s) =>
      new SphereGeometry(0.07, 12, 8)
        .scale(0.75, 0.62, 1.75)
        .translate(s * 0.11, 0.04, 0.05 + s * 0.05),
    ),
    skin: [
      new CylinderGeometry(0.052, 0.06, 0.12, 12).translate(0, 1.5, 0),
      new SphereGeometry(0.1, 18, 14).scale(0.86, 1.14, 0.98).translate(0, 1.62, 0.012),
      ...pair((s) => new SphereGeometry(0.045, 10, 8).translate(s * 0.243, 0.81, 0.09)),
    ],
    helmet: [
      new SphereGeometry(0.115, 18, 8, 0, FULL_TURN, 0, Math.PI / 2).translate(0, 1.64, 0),
      new CylinderGeometry(0.135, 0.135, 0.012, 20).translate(0, 1.64, 0.022),
    ],
  };
  const names = Object.keys(parts) as Cloth[];
  return merged(names.flatMap((name) => parts[name].map((part) => coloured(part, name))));
}

export function buildPerson(material: MeshStandardMaterial, light?: PlasmaLight): Mesh {
  material.vertexColors = true;
  if (light) litByPlasma(material, light, { level: 1.1, fade: 0 });
  const person = new Mesh(personGeometry(), material);
  person.position.y = FLOOR_LEVEL;
  return person;
}

export const PARTED_SPOT = { x: -1.75, z: 2.3 } as const;
