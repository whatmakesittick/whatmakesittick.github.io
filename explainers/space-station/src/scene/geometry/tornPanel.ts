import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import type { ScenePoint } from '../../model/frame';
import type { Bin, Look } from './bin';

type PanelPoint = readonly [along: number, across: number];

const HONEYCOMB: Look = { color: '#7a5f49', roughness: 0.9, metalness: 0.1, heat: 0.5 };
const TIP: PanelPoint = [-0.45, -0.46];
const NEAR: PanelPoint = [-0.46, 0.46];
const FAR: PanelPoint = [0.34, -0.38];
const CURL = { steps: 16, radius: 0.3 } as const;
const LIFT = 0.008;

function triangles(position: number[], uv: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function curledSheet([long, thick, wide]: ScenePoint, inside: boolean): BufferGeometry {
  const floor = -thick / 2 - LIFT * 2;
  const corner = ([along, across]: PanelPoint): Vector3 =>
    new Vector3(along * long, floor, across * wide);
  const [tip, near, far] = [TIP, NEAR, FAR].map(corner);
  const fold = far.clone().sub(near);
  const foot = near
    .clone()
    .addScaledVector(fold, tip.clone().sub(near).dot(fold) / fold.lengthSq());
  const away = tip.clone().sub(foot);
  const reach = away.length();
  away.normalize();
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= CURL.steps; i += 1) {
    const t = i / CURL.steps;
    const angle = (t * reach) / CURL.radius;
    for (const end of [near, far]) {
      const point = end.clone().lerp(foot, t);
      point.addScaledVector(away, Math.sin(angle) * CURL.radius);
      point.y -= (1 - Math.cos(angle)) * CURL.radius;
      position.push(point.x, point.y, point.z);
      uv.push(0.2 + 0.6 * t, end === near ? 0.8 : 0.2);
    }
    if (i === CURL.steps) break;
    const a = i * 2;
    index.push(
      ...(inside ? [a, a + 1, a + 3, a, a + 3, a + 2] : [a, a + 3, a + 1, a, a + 2, a + 3]),
    );
  }
  return triangles(position, uv, index);
}

export function tornPanel(paint: Bin, bare: Bin, look: Look, size: ScenePoint): void {
  const [long, thick, wide] = size;
  paint.box(look, [0, 0, 0], size, { uv: [1 / long, 1 / wide], shade: 0.97 });
  const y = -thick / 2 - LIFT;
  const corners = [TIP, NEAR, FAR].flatMap(([x, z]) => [x * long, y, z * wide]);
  const hole = triangles(corners, [TIP, NEAR, FAR].flat(), [0, 1, 2]);
  if (hole.getAttribute('normal').getY(0) > 0) hole.setIndex([0, 2, 1]).computeVertexNormals();
  bare.add(hole, HONEYCOMB);
  hole.dispose();
  for (const inside of [true, false]) {
    const sheet = curledSheet(size, inside);
    paint.add(sheet, look, { shade: inside ? 0.85 : 1 });
    sheet.dispose();
  }
}
