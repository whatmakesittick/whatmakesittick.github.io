import {
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Group } from 'three';
import { registered } from '@core/scene/meshes';
import { namedGroup } from '@core/scene/parts';
import { BEHIND_GLASS_Z } from '../../model/layout';
import { lonToX } from '../../model/scale';
import { FLOAT_HOMES_E } from '../../model/waves';
import { MARKERS } from '../../theme';
import { surfaceYAt } from '../drawnOcean';
import type { DrawnOcean } from '../drawnOcean';
import { FINISHES } from '../finishes';
import type { PartContext } from './context';

const BALL = { radius: 0.13, lift: 0.055, across: 24, up: 16 } as const;
const BAND = { radius: 0.126, tube: 0.018 } as const;
const HOME_RING = { inner: 0.17, outer: 0.2, lift: 0.045, opacity: 0.5 } as const;
const BOB = { height: 0.018, speed: 1.5, turn: 1.9, tilt: 0.16 } as const;
const COUNT = FLOAT_HOMES_E.length;

export interface Floats {
  readonly root: Group;
  set(ocean: DrawnOcean, clock: number, share: number): void;
}

export function buildFloats(context: PartContext): Floats {
  const { materials, tracker } = context;
  const root = namedGroup('floats');
  const many = (geometry: BufferGeometry, material: Material) => {
    const mesh = new InstancedMesh(tracker.track(geometry), material, COUNT);
    mesh.frustumCulled = false;
    tracker.track(mesh);
    root.add(mesh);
    return mesh;
  };
  const balls = many(
    new SphereGeometry(BALL.radius, BALL.across, BALL.up),
    materials.get('floats', FINISHES.float),
  );
  const bands = many(
    new TorusGeometry(BAND.radius, BAND.tube, 8, BALL.across).rotateX(Math.PI / 2),
    materials.get('floats', FINISHES.band),
  );
  const rings = many(
    new RingGeometry(HOME_RING.inner, HOME_RING.outer, 40).rotateX(-Math.PI / 2),
    registered(
      context,
      'floats',
      new MeshBasicMaterial({
        color: MARKERS.thermometer,
        transparent: true,
        opacity: HOME_RING.opacity,
        depthWrite: false,
        side: DoubleSide,
      }),
    ),
  );
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const axis = new Vector3(0.3, 0, 1).normalize();
  const place = new Vector3();
  const size = new Vector3();
  return {
    root,
    set(ocean, clock, share) {
      size.setScalar(Math.max(share, 0.001));
      FLOAT_HOMES_E.forEach((homeE, index) => {
        const lonE = ocean.floatsE[index];
        const beat = clock * BOB.speed + index * BOB.turn;
        place.set(
          lonToX(lonE),
          surfaceYAt(ocean, lonE) + BALL.lift + Math.sin(beat) * BOB.height,
          BEHIND_GLASS_Z,
        );
        turn.setFromAxisAngle(axis, Math.cos(beat * 0.8) * BOB.tilt);
        matrix.compose(place, turn, size);
        balls.setMatrixAt(index, matrix);
        bands.setMatrixAt(index, matrix);
        place.set(lonToX(homeE), surfaceYAt(ocean, homeE) + HOME_RING.lift, BEHIND_GLASS_Z);
        matrix.compose(place, turn.identity(), size);
        rings.setMatrixAt(index, matrix);
      });
      [balls, bands, rings].forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
      });
    },
  };
}
