import { CylinderGeometry, Object3D } from 'three';
import type { BufferGeometry } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, Point } from '../../../ids';
import type { PartContext } from '../context';
import type {
  BuildRobotModule,
  FigureMount,
  ModuleInstance,
  RobotModule,
  RobotView,
} from '../robot/kit';
import type { BodyLabelId } from '../types';
import type { Arm, ArmShared } from './arm';
import { mountArm } from './arm';
import { FOREARM_LABEL_POINTS, forearmGeometries } from './forearm';
import { FINGERTIP_LABEL_POINT, PALM_LABEL_POINT, handSources } from './hand';
import { HandShell, ToneMaterial, handMaterials } from './materials';

const GLOW_INFLATE = { base: 0.0004, perMetre: 0.0016, max: 0.004 };
const GLOW_STRENGTH = { min: 0.25, holdShare: 1.4 };

function anchor(parent: Object3D, [x, y, z]: Point): Object3D {
  const object = new Object3D();
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function labelsFor(figure: FigureMount, right: Arm): Map<BodyLabelId, Object3D> {
  return new Map<BodyLabelId, Object3D>([
    ['forearmActuators', anchor(right.forearm, FOREARM_LABEL_POINTS.forearmActuators)],
    ['wristActuator', anchor(right.forearm, FOREARM_LABEL_POINTS.wristActuator)],
    ['cables', anchor(right.forearm, FOREARM_LABEL_POINTS.cables)],
    ['hand', anchor(right.hand, PALM_LABEL_POINT)],
    ['fingertips', anchor(figure.segment('rightIndex3'), FINGERTIP_LABEL_POINT)],
  ]);
}

function glowStrength(state: AssemblyState): number {
  const { holding, squeeze, need } = state.reading.grip;
  if (!holding || squeeze <= 0) return 0;
  const share = need > 0 ? squeeze / (need * GLOW_STRENGTH.holdShare) : 1;
  return Math.min(1, Math.max(GLOW_STRENGTH.min, share));
}

function inflateAt(distance: number): number {
  return Math.min(GLOW_INFLATE.max, GLOW_INFLATE.base + GLOW_INFLATE.perMetre * distance);
}

function mountWith(context: PartContext, shared: Omit<ArmShared, 'tones' | 'shell'>) {
  return (figure: FigureMount): ModuleInstance => {
    const tones = {
      rotary: new ToneMaterial(context, 'wristActuator', 'rotary'),
      linear: new ToneMaterial(context, 'forearmActuators', 'linear'),
    };
    const shell = new HandShell(context);
    const track = (geometry: BufferGeometry) => void context.tracker.track(geometry);
    const arms = {
      right: mountArm(figure, 'right', { ...shared, tones, shell }, track),
      left: mountArm(figure, 'left', { ...shared, tones, shell }, track),
    };
    const walker = figure.role === 'walker';
    let inflate = inflateAt(1);
    let strength = 0;
    let slipping = false;
    const applyGlow = () =>
      arms.right.setGlow(
        inflate,
        slipping ? shared.materials.warning : shared.materials.squeeze,
        strength,
      );
    return {
      labels: labelsFor(figure, arms.right),
      setState(state: AssemblyState, robot: RobotView) {
        tones.rotary.setShell(robot.shell);
        tones.linear.setShell(robot.shell);
        arms.right.setState(state, robot);
        arms.left.setState(state, robot);
        strength = walker ? glowStrength(state) : 0;
        slipping = state.reading.grip.slipping;
        applyGlow();
      },
      update(_deltaSeconds: number, cameraDistance: number) {
        const next = inflateAt(cameraDistance);
        if (strength > 0 && Math.abs(next - inflate) > 1e-4) {
          inflate = next;
          applyGlow();
        }
        return false;
      },
    };
  };
}

export const buildHands: BuildRobotModule = function* (context: PartContext): Steps<RobotModule> {
  const forearm = forearmGeometries();
  yield;
  const hand = handSources();
  yield;
  Object.values(forearm).forEach((geometry) => context.tracker.track(geometry));
  const shared = {
    forearm,
    hand,
    unitRod: context.tracker.track(new CylinderGeometry(1, 1, 1, 10)),
    unitFerrule: context.tracker.track(new CylinderGeometry(1, 1, 1, 14)),
    materials: handMaterials(context),
  };
  return { mount: mountWith(context, shared) };
};
