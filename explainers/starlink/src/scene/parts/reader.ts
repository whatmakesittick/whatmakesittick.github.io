import { Vector3 } from 'three';
import type { Group, IUniform, Quaternion } from 'three';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { groundAngleRad } from '../../model/coverage';
import { READER_LON_E } from '../../model/layout';
import { EARTH_RADIUS, ORBIT_HEIGHT, ORBIT_HEIGHT_KM, geographic } from '../../model/scale';
import { MESSAGE, NET } from '../../theme';
import { LAYERS } from '../constants';
import type { PartContext } from './context';
import { BEACON_GLSL, Glow } from './glow';
import { GroundCircle } from './groundCircle';
import { EARTH_MIDDLE } from './places';

const MARK_PX = 26;
const MARK_LIFT = 0.45;
const UP = new Vector3(0, 1, 0);

export class Reader {
  readonly group: Group = namedGroup('reader');
  private readonly spot: Group;

  constructor(context: PartContext, presence: IUniform<number>) {
    this.group.position.copy(EARTH_MIDDLE);
    this.spot = namedGroup('spot', this.group);
    const mark = new Glow(
      context,
      'reader',
      { color: MESSAGE.question, leastPx: MARK_PX, order: LAYERS.glow, fragment: BEACON_GLSL },
      presence,
    );
    mark.mesh.position.y = EARTH_RADIUS + MARK_LIFT;
    const circle = new GroundCircle(context, 'reader', NET.inView, presence);
    circle.angle = groundAngleRad(ORBIT_HEIGHT_KM);
    circle.lift = ORBIT_HEIGHT;
    this.spot.add(mark.mesh, circle.mesh);
    context.anchors.set('reader', anchorAt(this.spot, 0, EARTH_RADIUS, 0));
  }

  turn(ground: Quaternion): void {
    this.group.quaternion.copy(ground);
  }

  show(latitude: number): void {
    const outward = new Vector3(...geographic(latitude, READER_LON_E));
    this.spot.quaternion.setFromUnitVectors(UP, outward);
  }
}
