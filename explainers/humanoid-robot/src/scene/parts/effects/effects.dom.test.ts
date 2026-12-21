import { describe, expect, it } from 'vitest';
import type { InstancedMesh } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, BalanceReading, RobotReading } from '../../../ids';
import { fitAt } from '../../../model/fit';
import { poseAt } from '../../../model/motion';
import { phaseAt } from '../../../model/phases';
import { BODY_WEIGHT_N } from '../../../model/scale';
import { forwardKinematics } from '../../../model/skeleton';
import type { PartContext } from '../context';
import type { EffectsPart } from '../types';
import { buildEffects } from '.';

const FRAME_SECONDS = 1 / 30;
const NEAR_M = 1.3;
const FAR_M = 4.5;
const SECONDS = 2.5;

function balance(reading: Pick<RobotReading, 'skeleton'>): BalanceReading {
  const [x, y, z] = reading.skeleton.pelvis.position;
  const cop = [x, 0, z] as const;
  return {
    com: [x, y, z],
    cop,
    copLeft: cop,
    copRight: null,
    leftDown: true,
    rightDown: false,
    leftShare: 1,
    groundLeft: BODY_WEIGHT_N,
    groundRight: 0,
    lead: 0,
  };
}

function stateAt(section: boolean, forces = true): AssemblyState {
  const choices = { fit: 'clean' as const, gait: 'gen2' as const, kneeBend: null };
  const pose = poseAt(SECONDS, choices);
  const skeleton = forwardKinematics(pose);
  const fit = fitAt(SECONDS, { fit: 'clean', grip: 'right' }, skeleton);
  const knee = {
    angle: 0.3,
    actuatorLength: 0.3,
    rodExtension: 0.1,
    screwTurns: 0,
    legLoad: BODY_WEIGHT_N,
    pushLinkage: 1500,
    pushLever: 0,
  };
  const reading = {
    phase: phaseAt(SECONDS),
    seconds: SECONDS,
    choices,
    pose,
    skeleton,
    knee,
    balance: balance({ skeleton }),
    grip: { holding: true, squeeze: 27, need: 18, slipping: false, partWeight: 21.6 },
    fit,
    unfinished: { pose, skeleton, knee, light: 0 },
    fingerClose: 1,
  } satisfies RobotReading;
  return {
    phase: SECONDS,
    playing: false,
    reading,
    view: { shell: true, forces, cables: false, labels: true },
    shell: { share: 1, instant: true },
    labelSet: 'walker',
    section,
    focus: 'all',
    scheme: 'dark',
  };
}

function hidden(part: EffectsPart, id: 'centreOfMass' | 'pressurePoint'): boolean {
  let node = part.labels.get(id) ?? null;
  while (node && node !== part.group) {
    if (!node.visible) return true;
    node = node.parent;
  }
  return false;
}

function build(): EffectsPart {
  const context: PartContext = {
    materials: new MaterialLibrary(),
    textures: { dispose: () => undefined } as unknown as SceneTextures,
    tracker: new ResourceTracker(),
    environment: null,
    invalidate: () => undefined,
    scheme: 'dark',
    software: false,
  };
  return runNow(buildEffects(context));
}

function arrowCounts(part: EffectsPart): number[] {
  const counts: number[] = [];
  part.group.traverse((object) => {
    const mesh = object as InstancedMesh;
    if (mesh.isInstancedMesh && mesh.geometry.type === 'ConeGeometry') counts.push(mesh.count);
  });
  return counts;
}

describe('humanoid robot effects', () => {
  it('draws the floor push and the knee push in the knee section, the weight and the squeeze elsewhere', () => {
    const part = build();
    part.setState(stateAt(true));
    expect(arrowCounts(part)).toEqual([1, 1, 0]);
    part.setState(stateAt(false));
    expect(arrowCounts(part)).toEqual([2, 0, 3]);
    expect(hidden(part, 'centreOfMass')).toBe(false);
    part.setState(stateAt(false, false));
    expect(hidden(part, 'centreOfMass')).toBe(true);
    expect(hidden(part, 'pressurePoint')).toBe(true);
  });

  it('anchors the three overlay labels', () => {
    const part = build();
    part.setState(stateAt(false));
    expect([...part.labels.keys()].sort()).toEqual([
      'centreOfMass',
      'groundForce',
      'pressurePoint',
    ]);
    part.labels.forEach((anchor) => expect(anchor.parent).not.toBeNull());
  });

  it('asks for a frame only while the widths follow a camera move', () => {
    const part = build();
    part.setState(stateAt(false));
    expect(part.update(FRAME_SECONDS, NEAR_M)).toBe(false);
    expect(part.update(FRAME_SECONDS, NEAR_M)).toBe(false);
    expect(part.update(FRAME_SECONDS, FAR_M)).toBe(true);
    expect(part.update(FRAME_SECONDS, FAR_M)).toBe(false);
  });
});
