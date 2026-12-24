import { Matrix4, Vector3 } from 'three';
import { PARKING_PLACE, PUMP_PLACE } from '../../../model/site';
import type { ScenePoint } from '../../../model/frame';
import { PUMP } from '../repair/dimensions';

const [CENTRE_X, CENTRE_Y, CENTRE_Z] = PUMP_PLACE.centre;

export const BAY_IN_SCENE: Matrix4 = new Matrix4()
  .makeBasis(new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, -1, 0))
  .setPosition(CENTRE_X - PUMP.height / 2, CENTRE_Y, CENTRE_Z);

export const SCENE_IN_BAY = BAY_IN_SCENE.clone().invert();

export const inBay = (point: ScenePoint): Vector3 =>
  new Vector3(...point).applyMatrix4(SCENE_IN_BAY);

export const wayInBay = (way: ScenePoint): Vector3 =>
  new Vector3(...way).transformDirection(SCENE_IN_BAY);

const MIDDLE = new Vector3(0, PUMP.height / 2, 0);

function stowed(centre: ScenePoint): Matrix4 {
  const turned = new Matrix4().makeRotationZ(-Math.PI / 2);
  const middle = MIDDLE.clone().applyMatrix4(turned);
  return turned.setPosition(inBay(centre).sub(middle));
}

export const PARKED_OLD: Matrix4 = stowed(PARKING_PLACE);
const SPARE_PLACE: ScenePoint = [3.4, -1.15, -2.5];
export const STOWED_SPARE: Matrix4 = stowed(SPARE_PLACE);
