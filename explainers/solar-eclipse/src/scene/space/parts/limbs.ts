import { Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import { anchorAt } from '@core/scene/parts';
import { MOON_RADIUS } from '../../../model';
import type { SpaceContext } from '../context';

const SAGS = new Vector3(0, -0.12, 0);
const CONE_LABELS = { umbra: 0.45, penumbra: 0.6 } as const;
const INSIDE = 0.86;
const LONGEST_WAY = 14;
const STEP_BACK = { share: 0.05, times: 6, clearance: 1.04 } as const;

export interface Balls {
  readonly moon: Vector3;
  readonly ground: number;
  readonly radii: Readonly<Record<keyof typeof CONE_LABELS, number>>;
}

export interface Limbs {
  place(balls: Balls): void;
  face(camera: Camera): void;
}

export function buildLimbs({ anchors }: SpaceContext, stage: Object3D): Limbs {
  const [earth, moon, umbra, penumbra] = (['earth', 'moon', 'umbra', 'penumbra'] as const).map(
    (part) => {
      const anchor = anchorAt(stage, 0, 0, 0);
      anchors.set(part, anchor);
      return anchor;
    },
  );
  const [eye, look, toEye, out] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const origin = new Vector3();
  let balls: Balls | null = null;
  const onLimb = (anchor: Object3D, centre: Vector3, radius: number) => {
    toEye.copy(eye).sub(centre);
    const sine = Math.min(1, radius / toEye.length());
    out.copy(look).multiplyScalar(-toEye.dot(look)).add(toEye).addScaledVector(SAGS, radius);
    toEye.normalize();
    out.addScaledVector(toEye, -out.dot(toEye)).normalize();
    anchor.position
      .copy(centre)
      .addScaledVector(out, radius * Math.sqrt(1 - sine * sine))
      .addScaledVector(toEye, radius * sine);
  };
  const coversEarth = (place: Vector3) => {
    toEye.copy(place).sub(eye).normalize();
    return out.copy(eye).cross(toEye).length() < STEP_BACK.clearance;
  };
  const onCone = (anchor: Object3D, share: number, radius: number, tries: number) => {
    if (!balls) return;
    const z = balls.moon.z + (balls.ground - balls.moon.z) * share;
    out.set(-(eye.y - balls.moon.y), eye.x - balls.moon.x, 0);
    if (out.y < 0) out.negate();
    out.setLength(MOON_RADIUS + (radius - MOON_RADIUS) * share).multiplyScalar(INSIDE);
    anchor.position.set(balls.moon.x + out.x, balls.moon.y + out.y, z);
    if (tries > 0 && coversEarth(anchor.position))
      onCone(anchor, share - STEP_BACK.share, radius, tries - 1);
  };
  const settle = () => {
    if (!balls) return;
    const near = Math.min(1, LONGEST_WAY / (balls.moon.z - balls.ground));
    onLimb(earth, origin, 1);
    onLimb(moon, balls.moon, MOON_RADIUS);
    onCone(umbra, CONE_LABELS.umbra * near, balls.radii.umbra, STEP_BACK.times);
    onCone(penumbra, CONE_LABELS.penumbra * near, balls.radii.penumbra, STEP_BACK.times);
    [earth, moon, umbra, penumbra].forEach((anchor) => anchor.updateMatrixWorld());
  };
  eye.set(-4, 3, 9);
  look.copy(eye).negate().normalize();
  return {
    place(next) {
      balls = next;
      settle();
    },
    face(camera) {
      stage.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
      look.set(0, 0, -1).transformDirection(camera.matrixWorld);
      look.applyQuaternion(stage.quaternion.clone().invert());
      settle();
    },
  };
}
