import { Group, InstancedMesh, Matrix4 } from 'three';
import { FINISH } from '../../finishes';
import { materialOf, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { gantry } from './gantry';
import { STATIONS } from './hall';
import { merged } from './shapes';

export function buildLine(context: PartContext): Group {
  const paint = gantry(0, false);
  const pairs = [
    [[...paint.steel, ...paint.chain], FINISH.fixtureSteel],
    [paint.orange, FINISH.hoistOrange],
    [paint.black, FINISH.satinBlack],
    [paint.yellow, FINISH.safetyYellow],
  ] as const;
  const group = new Group();
  const place = new Matrix4();
  pairs.forEach(([parts, finish]) => {
    const geometry = context.tracker.track(merged(parts));
    const material = materialOf(context, WORLD_GROUP, finish);
    const mesh = new InstancedMesh(geometry, material, STATIONS.length);
    STATIONS.forEach(({ x, z }, i) => mesh.setMatrixAt(i, place.makeTranslation(x, 0, z)));
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  return group;
}
