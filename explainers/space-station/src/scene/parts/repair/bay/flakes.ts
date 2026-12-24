import { InstancedMesh, Object3D, Vector3 } from 'three';
import type { BufferGeometry, Matrix4, Mesh } from 'three';
import { FULL_TURN, clamp } from '@core/math';
import { seededRandom } from '@core/random';
import { drum } from '../../../geometry/repair/solids';
import { TONE } from '../tones';
import { createBatch, materialOf } from '../looks';
import type { RepairKit, Skin } from '../looks';

export interface Flakes {
  readonly mesh: InstancedMesh<BufferGeometry>;
  setFlakes(shownShare: number, secondsOpen: number): void;
}

const FLAKE = { count: 48, radius: 0.003, thickness: 0.0006, life: 9, spread: 0.55 } as const;
const SPEED = { min: 0.05, max: 0.22 } as const;

export function createFlakes(kit: RepairKit, skin: Skin, opening: Matrix4): Flakes {
  const parts = createBatch().add('flake', drum(FLAKE.radius, FLAKE.thickness, 6), TONE.steel);
  const material = materialOf(kit, skin, 'hard');
  const [{ geometry }] = parts.build('flake', () => material, kit.context.tracker)
    .children as Mesh[];
  const mesh = new InstancedMesh<BufferGeometry>(geometry, material, FLAKE.count);
  mesh.name = 'ammonia-flakes';
  mesh.frustumCulled = false;
  const random = seededRandom(77);
  const flights = Array.from({ length: FLAKE.count }, (_, i) => ({
    start: (i / FLAKE.count) * FLAKE.life,
    way: new Vector3((random() - 0.5) * FLAKE.spread, 1, (random() - 0.5) * FLAKE.spread)
      .normalize()
      .multiplyScalar(SPEED.min + random() * (SPEED.max - SPEED.min)),
    spin: random() * FULL_TURN,
    size: 0.5 + random() * 0.9,
  }));
  const dummy = new Object3D();
  const setFlakes = (share: number, seconds: number) => {
    mesh.count = Math.round(clamp(share, 0, 1) * FLAKE.count);
    mesh.visible = mesh.count > 0;
    flights.slice(0, mesh.count).forEach(({ start, way, spin, size }, i) => {
      const age = (seconds + start) % FLAKE.life;
      dummy.position.copy(way).multiplyScalar(age).applyMatrix4(opening);
      dummy.rotation.set(spin + age * 1.3, spin * 2 + age * 0.9, 0);
      dummy.scale.setScalar(size * clamp(age * 3, 0, 1));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  setFlakes(0, 0);
  return { mesh, setFlakes };
}
