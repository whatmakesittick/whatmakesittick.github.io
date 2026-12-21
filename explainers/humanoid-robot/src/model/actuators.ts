import type { ActuatorDesignId, ActuatorFamily, JointId } from '../ids';
import { JOINTS, JOINT_SPECS } from './skeleton';

export type ActuatorUnit = 'newtonMetre' | 'newton';

export interface ActuatorDesign {
  readonly kind: ActuatorFamily;
  readonly rating: number;
  readonly unit: ActuatorUnit;
  readonly massKg: number;
}

export const ACTUATOR_DESIGNS: Readonly<Record<ActuatorDesignId, ActuatorDesign>> = {
  rotary20: { kind: 'rotary', rating: 20, unit: 'newtonMetre', massKg: 0.55 },
  rotary110: { kind: 'rotary', rating: 110, unit: 'newtonMetre', massKg: 1.62 },
  rotary180: { kind: 'rotary', rating: 180, unit: 'newtonMetre', massKg: 2.26 },
  linear500: { kind: 'linear', rating: 500, unit: 'newton', massKg: 0.36 },
  linear3900: { kind: 'linear', rating: 3900, unit: 'newton', massKg: 0.93 },
  linear8000: { kind: 'linear', rating: 8000, unit: 'newton', massKg: 2.2 },
};

export const BODY_JOINT_IDS: readonly JointId[] = JOINTS.filter(
  ({ design }) => design !== null,
).map(({ id }) => id);

export function designOf(joint: JointId): ActuatorDesignId | null {
  return JOINT_SPECS[joint].design;
}

export function familyOf(design: ActuatorDesignId): ActuatorFamily {
  return ACTUATOR_DESIGNS[design].kind;
}

export function bodyActuatorCount(): number {
  return BODY_JOINT_IDS.length;
}
