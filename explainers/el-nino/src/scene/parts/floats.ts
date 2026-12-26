import {
  BackSide,
  BufferAttribute,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Group, Material } from 'three';
import { clamp } from '@core/math';
import { registered } from '@core/scene/meshes';
import { namedGroup } from '@core/scene/parts';
import { lonToX } from '../../model/scale';
import { FLOAT_HOMES_E } from '../../model/waves';
import { MARKERS } from '../../theme';
import { surfaceYAt } from '../drawnOcean';
import type { DrawnOcean } from '../drawnOcean';
import { FINISHES } from '../finishes';
import type { PartContext } from './context';
import { buildFloatMarks } from './floatMarks';

const BALL = { radius: 0.17, lift: 0.42, across: 28, up: 24 } as const;
const BAND = { from: -0.04, to: 0.36, color: '#fffaf0' } as const;
const OUTLINE = { share: 1.13, color: '#401408' } as const;
const LEAST_PIXELS = 12.5;
const MOST_GROWN = 2.1;
const BEHIND_GLASS = 0.05;
const BOB = { height: 0.13, speed: 1.5, turn: 1.9, tilt: 0.16 } as const;
const COUNT = FLOAT_HOMES_E.length;

export interface Floats {
  readonly root: Group;
  set(ocean: DrawnOcean, clock: number, share: number, cameraDistance: number): void;
}

function bandedBall(): BufferGeometry {
  const ball = new SphereGeometry(1, BALL.across, BALL.up);
  const position = ball.getAttribute('position');
  const orange = new Color(MARKERS.float);
  const pale = new Color(BAND.color);
  const colors = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) {
    const y = position.getY(index);
    (y > BAND.from && y < BAND.to ? pale : orange).toArray(colors, index * 3);
  }
  ball.setAttribute('color', new BufferAttribute(colors, 3));
  return ball;
}

export function floatScale(pixel: number, cameraDistance: number): number {
  const wanted = (LEAST_PIXELS * pixel * cameraDistance) / (2 * BALL.radius);
  return BALL.radius * clamp(wanted, 1, MOST_GROWN);
}

export function buildFloats(context: PartContext): Floats {
  const { materials, tracker, fields } = context;
  const root = namedGroup('floats');
  const many = (geometry: BufferGeometry, material: Material) => {
    const mesh = new InstancedMesh(tracker.track(geometry), material, COUNT);
    mesh.frustumCulled = false;
    tracker.track(mesh);
    root.add(mesh);
    return mesh;
  };
  const balls = many(bandedBall(), materials.get('floats', FINISHES.float));
  const outlines = many(
    new SphereGeometry(OUTLINE.share, BALL.across, BALL.up),
    registered(
      context,
      'floats',
      new MeshBasicMaterial({ color: OUTLINE.color, side: BackSide, toneMapped: false }),
    ),
  );
  const marks = buildFloatMarks(context);
  root.add(marks.mesh);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const axis = new Vector3(0.3, 0, 1).normalize();
  const place = new Vector3();
  const size = new Vector3();
  return {
    root,
    set(ocean, clock, share, cameraDistance) {
      const radius = floatScale(fields.uniforms.uPixel.value, cameraDistance);
      const z = -radius - BEHIND_GLASS;
      size.setScalar(Math.max(share * radius, 0.001));
      const xs = Array.from(ocean.floatsE, lonToX);
      xs.forEach((x, index) => {
        const beat = clock * BOB.speed + index * BOB.turn;
        const y = surfaceYAt(ocean, ocean.floatsE[index]);
        place.set(x, y + (BALL.lift + Math.sin(beat) * BOB.height) * radius, z);
        turn.setFromAxisAngle(axis, Math.cos(beat * 0.8) * BOB.tilt);
        matrix.compose(place, turn, size);
        balls.setMatrixAt(index, matrix);
        outlines.setMatrixAt(index, matrix);
      });
      marks.set(xs, radius, z);
      balls.instanceMatrix.needsUpdate = true;
      outlines.instanceMatrix.needsUpdate = true;
    },
  };
}
