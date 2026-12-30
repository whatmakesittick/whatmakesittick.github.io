import { Vector3 } from 'three';
import type { Camera, Object3D, Vector2 } from 'three';
import { smoothstep } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import { MOON_RADIUS } from '../../../model';
import type { SpaceContext } from '../context';

const SAGS = new Vector3(0, -0.12, 0);
const SUNWARDS = new Vector3(0, 0, 1);
const MARK_GAP_PX = 9;
const HIDDEN_BY_A_MARK_PX = { surely: 14, never: 30 } as const;
const UPRIGHT_SCALE = 5;
const CONE_LABELS = {
  umbra: { share: 0.24, dark: 0.35, pale: 0 },
  penumbra: { share: 0.5, dark: 0.5, pale: 0.5 },
} as const;
const STEP_BACK = { share: 0.05, times: 6, clearance: 1.04 } as const;

export interface Balls {
  readonly moon: Vector3;
  readonly ground: number;
  readonly spread: Vector2;
}

export interface Limbs {
  place(balls: Balls): void;
  face(camera: Camera, height: number): void;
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
  const [origin, beside] = [new Vector3(), new Vector3()];
  let pixel = 0;
  let balls: Balls | null = null;
  const onLimb = (anchor: Object3D, centre: Vector3, radius: number) => {
    toEye.copy(eye).sub(centre);
    const sine = Math.min(1, radius / toEye.length());
    const pixelThere = pixel * toEye.length();
    const { surely, never } = HIDDEN_BY_A_MARK_PX;
    const hidden = 1 - smoothstep(radius / pixelThere, surely, never);
    const clear = MARK_GAP_PX * pixelThere * hidden;
    out.copy(look).multiplyScalar(-toEye.dot(look)).add(toEye).addScaledVector(SAGS, radius);
    toEye.normalize();
    out.addScaledVector(toEye, -out.dot(toEye)).normalize();
    beside.crossVectors(SUNWARDS, toEye).normalize();
    if (beside.y < 0) beside.negate();
    out.lerp(beside, hidden).normalize();
    anchor.position
      .copy(centre)
      .addScaledVector(out, radius * Math.sqrt(1 - sine * sine) + clear)
      .addScaledVector(toEye, radius * sine);
  };
  const coversEarth = (place: Vector3) => {
    toEye.copy(place).sub(eye).normalize();
    return out.copy(eye).cross(toEye).length() < STEP_BACK.clearance;
  };
  const onCone = (
    anchor: Object3D,
    cone: keyof typeof CONE_LABELS,
    share: number,
    tries: number,
  ) => {
    if (!balls) return;
    const { moon: from, ground, spread } = balls;
    const { dark, pale } = CONE_LABELS[cone];
    const down = (from.z - ground) * share;
    const darkRadius = Math.max(MOON_RADIUS + spread.y * down, 0);
    const paleRadius = MOON_RADIUS + spread.x * down;
    out.set(-(eye.y - from.y), eye.x - from.x, 0);
    if (out.y < 0) out.negate();
    out.setLength(darkRadius * dark + paleRadius * pale);
    anchor.position.set(from.x + out.x, from.y + out.y, from.z - down);
    if (tries > 0 && coversEarth(anchor.position))
      onCone(anchor, cone, share - STEP_BACK.share, tries - 1);
  };
  const settle = () => {
    if (!balls) return;
    onLimb(earth, origin, 1);
    onLimb(moon, balls.moon, MOON_RADIUS);
    onCone(umbra, 'umbra', CONE_LABELS.umbra.share, STEP_BACK.times);
    onCone(penumbra, 'penumbra', CONE_LABELS.penumbra.share, STEP_BACK.times);
    [earth, moon, umbra, penumbra].forEach((anchor) => anchor.updateMatrixWorld());
  };
  eye.set(-4, 3, 9);
  look.copy(eye).negate().normalize();
  return {
    place(next) {
      balls = next;
      settle();
    },
    face(camera, height) {
      pixel = 2 / (camera.projectionMatrix.elements[UPRIGHT_SCALE] * height);
      stage.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
      look.set(0, 0, -1).transformDirection(camera.matrixWorld);
      look.applyQuaternion(stage.quaternion.clone().invert());
      settle();
    },
  };
}
