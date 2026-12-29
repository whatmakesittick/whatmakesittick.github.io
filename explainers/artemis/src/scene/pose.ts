import { Matrix4, Vector3 } from 'three';
import type { Box3, Object3D } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import type { AreaShape, Direction, PieceReading, Point, PoseReading, RegionId } from '../ids';
import { sideOf } from '../model/pieces';
import { REGIONS, VIEW_DIRECTIONS } from '../model/scale';
import { cross, normalised, scaled, sum } from '../model/vectors';

type Basis = readonly [side: Direction, nose: Direction, front: Direction];

function basisOf(nose: Direction): Basis {
  const side = sideOf(nose);
  return [side, nose, cross(side, nose)];
}

const turning = new Matrix4();
const columns = [new Vector3(), new Vector3(), new Vector3()] as const;

function pointAlong(object: Object3D, nose: Direction): void {
  basisOf(nose).forEach((column, index) => columns[index].set(...column));
  object.quaternion.setFromRotationMatrix(turning.makeBasis(...columns));
}

export function axisPoint({ nose, focus }: PoseReading, along: number, side = 0, front = 0): Point {
  const [sideAxis, , frontAxis] = basisOf(nose);
  return sum(scaled(nose, along - focus), scaled(sideAxis, side), scaled(frontAxis, front));
}

export function applyPose(object: Object3D, pose: PoseReading): void {
  object.position.set(...axisPoint(pose, 0));
  pointAlong(object, pose.nose);
}

export function applyPiece(object: Object3D, { at, nose, turn, state }: PieceReading): void {
  object.position.set(...at);
  pointAlong(object, nose);
  object.rotateZ(turn);
  object.visible = state !== 'gone';
}

export function viewDirection(id: RegionId, shape: AreaShape, { nose }: PoseReading): Direction {
  const { frame, [shape]: direction } = VIEW_DIRECTIONS[id];
  if (frame === 'stage') return normalised(direction);
  const [side, along, front] = basisOf(nose);
  const [x, y, z] = direction;
  return normalised(sum(scaled(side, x), scaled(along, y), scaled(front, z)));
}

export function regionBox(id: RegionId, pose: PoseReading): Box3 {
  const { box, axis } = REGIONS[id];
  const region = regionFromSpec(box);
  if (axis !== undefined) region.translate(new Vector3(...axisPoint(pose, axis)));
  if (id === 'pad') region.translate(new Vector3(0, -pose.lift, 0));
  return region;
}
