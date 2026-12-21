import { CylinderGeometry } from 'three';
import type { Object3D } from 'three';
import { clamp, lerp } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { BufferGeometry } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState } from '../../../ids';
import { schemeColors } from '../../../theme';
import type { PartContext } from '../context';
import { wakeOf, waveAt } from '../internals/paint';
import type { BuildRobotModule, FigureMount, ModuleInstance, RobotModule } from '../robot/kit';
import type { BodyLabelId } from '../types';
import type { ArmShared } from './arm';
import { mountArm } from './arm';
import { FOREARM_LABELS, forearmGeometries } from './forearm';
import { FINGERTIP_LABEL_POINT, PALM_LABEL_POINT, handSources } from './hand';
import { coverFade, handMaterials, shellFade, toneMaterial } from './materials';

type Shared = Omit<ArmShared, 'tones' | 'fades'>;

const INFLATE_BASE = 0.0004;
const INFLATE_PER_METRE = 0.0016;
const INFLATE_MAX = 0.004;
const GLOW_MIN = 0.25;
const HOLD_SHARE = 1.4;
const FOREARM_REACH = 0.85;
const ASLEEP_TONE = 0.5;

function glowStrength(state: AssemblyState): number {
  const { holding, squeeze, need } = state.reading.grip;
  if (!holding || squeeze <= 0) return 0;
  const share = need > 0 ? squeeze / (need * HOLD_SHARE) : 1;
  return clamp(share, GLOW_MIN, 1);
}

function inflateAt(distance: number): number {
  return Math.min(INFLATE_MAX, INFLATE_BASE + INFLATE_PER_METRE * distance);
}

function mountHands(context: PartContext, shared: Shared, figure: FigureMount): ModuleInstance {
  const tones = {
    rotary: toneMaterial(context, 'wristActuator', 'rotary'),
    linear: toneMaterial(context, 'forearmActuators', 'linear'),
  };
  const fades = { shell: shellFade(context), covers: coverFade(context) };
  const track = (geometry: BufferGeometry) => void context.tracker.track(geometry);
  const [right, left] = (['right', 'left'] as const).map((side) =>
    mountArm(figure, side, { ...shared, tones, fades }, track),
  );
  const { squeeze, warning } = shared.materials;
  const walker = figure.role === 'walker';
  let inflate = inflateAt(1);
  let strength = 0;
  let slipping = false;
  const applyGlow = () => right.setGlow(inflate, slipping ? warning : squeeze, strength);
  return {
    labels: new Map<BodyLabelId, Object3D>([
      ...FOREARM_LABELS.map(([id, point]): [BodyLabelId, Object3D] => [
        id,
        anchorAt(right.forearm, ...point),
      ]),
      ['hand', anchorAt(right.hand, ...PALM_LABEL_POINT)],
      ['fingertips', anchorAt(figure.segment('rightIndex3'), ...FINGERTIP_LABEL_POINT)],
    ]),
    setState(state, robot) {
      const reveal = state.view.cables ? 1 : 1 - robot.shell;
      const wake = waveAt(wakeOf(state.reading), FOREARM_REACH);
      Object.values(tones).forEach((tone) =>
        walker ? tone.setReveal(reveal, reveal) : tone.setReveal(lerp(ASLEEP_TONE, 1, wake), wake),
      );
      right.setState(state, robot);
      left.setState(state, robot);
      strength = walker ? glowStrength(state) : 0;
      slipping = state.reading.grip.slipping;
      applyGlow();
    },
    update(_deltaSeconds, cameraDistance) {
      const next = inflateAt(cameraDistance);
      if (strength > 0 && Math.abs(next - inflate) > 1e-4) {
        inflate = next;
        applyGlow();
      }
      return false;
    },
  };
}

export const buildHands: BuildRobotModule = function* (context: PartContext): Steps<RobotModule> {
  const colors = schemeColors(context.scheme);
  const forearm = forearmGeometries(colors.satinBlack, colors.shell);
  yield;
  const hand = handSources();
  yield;
  const track = <G extends BufferGeometry>(geometry: G) => context.tracker.track(geometry);
  Object.values(forearm).forEach(track);
  const shared: Shared = {
    forearm,
    hand,
    rod: track(new CylinderGeometry(1, 1, 1, 10)),
    ferrule: track(new CylinderGeometry(1, 1, 1, 14)),
    materials: handMaterials(context),
  };
  return { mount: (figure) => mountHands(context, shared, figure) };
};
