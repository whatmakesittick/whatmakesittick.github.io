import { describe, expect, it } from 'vitest';
import { ACTUATOR_DESIGN_IDS } from '../ids';
import type { ActuatorDesignId, JointId } from '../ids';
import {
  ACTUATOR_DESIGNS,
  BODY_JOINT_IDS,
  bodyActuatorCount,
  designOf,
  familyOf,
} from './actuators';

const BODY_ACTUATORS = 28;
const PER_FAMILY = 14;
const STRONGEST_JOINTS: readonly JointId[] = [
  'rightKneePitch',
  'leftKneePitch',
  'rightHipPitch',
  'leftHipPitch',
];

function designsOf(ids: readonly ActuatorDesignId[]): number {
  return new Set(ids).size;
}

describe('actuators', () => {
  it('drives 28 body joints with 14 rotary and 14 linear actuators in six designs', () => {
    expect(bodyActuatorCount()).toBe(BODY_ACTUATORS);
    const designs = BODY_JOINT_IDS.map((id) => designOf(id)).filter(
      (design): design is ActuatorDesignId => design !== null,
    );
    expect(designs).toHaveLength(BODY_ACTUATORS);
    expect(designs.filter((design) => familyOf(design) === 'rotary')).toHaveLength(PER_FAMILY);
    expect(designs.filter((design) => familyOf(design) === 'linear')).toHaveLength(PER_FAMILY);
    expect(designsOf(designs)).toBe(ACTUATOR_DESIGN_IDS.length);
  });

  it('puts the strongest linear design in the knees and the hip pitch', () => {
    STRONGEST_JOINTS.forEach((id) => expect(designOf(id)).toBe('linear8000'));
    expect(ACTUATOR_DESIGNS.linear8000).toEqual({
      kind: 'linear',
      rating: 8000,
      unit: 'newton',
      massKg: 2.2,
    });
  });

  it('leaves the neck, toes and fingers out of the 2022 body', () => {
    expect(designOf('neckYaw')).toBeNull();
    expect(designOf('rightToePitch')).toBeNull();
    expect(designOf('leftThumbSwing')).toBeNull();
    expect(designOf('rightIndexTip')).toBeNull();
  });

  it('measures rotary designs in newton metres and linear ones in newtons', () => {
    ACTUATOR_DESIGN_IDS.forEach((id) =>
      expect(ACTUATOR_DESIGNS[id].unit).toBe(familyOf(id) === 'rotary' ? 'newtonMetre' : 'newton'),
    );
  });
});
