import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import { ANCHOR_IDS, LABEL_SET_IDS, PART_IDS, REGION_IDS } from '../ids';
import type {
  AssemblyState,
  BalanceReading,
  FitId,
  GripId,
  GripReading,
  KneeReading,
  LabelSet,
  Point,
  RobotReading,
  SkeletonTransforms,
} from '../ids';
import { fitAt } from '../model/fit';
import { poseAt } from '../model/motion';
import { FIT_KEYS, phaseAt } from '../model/phases';
import { BODY_WEIGHT_N } from '../model/scale';
import { forwardKinematics } from '../model/skeleton';
import { unfinishedPoseAt, visorLightAt } from '../model/unfinished';
import { createAssembly } from './assembly';

const VIEW = { shell: true, forces: true, cables: false, labels: true };
const KNEE: KneeReading = {
  angle: 0,
  actuatorLength: 0.3,
  rodExtension: 0.1,
  screwTurns: 0,
  legLoad: 0,
  pushLinkage: 0,
  pushLever: 0,
};
const GRIP: GripReading = {
  holding: true,
  squeeze: 27,
  need: 18,
  slipping: false,
  partWeight: 21.6,
};
const COM_ABOVE_PELVIS_M = 0.1;
const HALF = 0.5;
const NEAR_M = 0.25;
const TIMELINE = [0, 4.9, 9.8, 11.2, 13.2, 14.2, 15.6, 17, 19, 22.25, 30];

function onFloor([x, , z]: Point): Point {
  return [x, 0, z];
}

function balance(skeleton: SkeletonTransforms): BalanceReading {
  const right = onFloor(skeleton.rightFoot.position);
  const left = onFloor(skeleton.leftFoot.position);
  const [x, y, z] = skeleton.pelvis.position;
  return {
    com: [x, y + COM_ABOVE_PELVIS_M, z],
    cop: [(right[0] + left[0]) * HALF, 0, (right[2] + left[2]) * HALF],
    copLeft: left,
    copRight: right,
    leftDown: true,
    rightDown: true,
    leftShare: HALF,
    groundLeft: BODY_WEIGHT_N * HALF,
    groundRight: BODY_WEIGHT_N * HALF,
    lead: 0,
  };
}

function readingAt(seconds: number, fit: FitId, grip: GripId): RobotReading {
  const choices = { fit, gait: 'gen2' as const, kneeBend: null };
  const pose = poseAt(seconds, choices);
  const skeleton = forwardKinematics(pose);
  const fitReading = fitAt(seconds, { fit, grip }, skeleton);
  const unfinishedPose = unfinishedPoseAt(seconds, fitReading.fitted);
  return {
    phase: phaseAt(seconds),
    seconds,
    choices,
    pose,
    skeleton,
    knee: KNEE,
    balance: balance(skeleton),
    grip: GRIP,
    fit: fitReading,
    unfinished: {
      pose: unfinishedPose,
      skeleton: forwardKinematics(unfinishedPose),
      knee: KNEE,
      light: visorLightAt(seconds, fitReading.fitted),
    },
    fingerClose: 0,
  };
}

function stateAt(
  seconds: number,
  labelSet: LabelSet = 'walker',
  fit: FitId = 'clean',
  grip: GripId = 'right',
): AssemblyState {
  return {
    phase: seconds,
    playing: false,
    reading: readingAt(seconds, fit, grip),
    view: VIEW,
    shell: { share: 1, instant: true },
    labelSet,
    section: false,
    focus: 'all',
    scheme: 'dark',
  };
}

function build(seconds = 0) {
  const textures = { dispose: () => undefined } as unknown as SceneTextures;
  return runNow(
    createAssembly(
      { materials: new MaterialLibrary(), textures, camera: new Vector3() },
      stateAt(seconds),
    ),
  );
}

function worldOf(assembly: ReturnType<typeof build>, set: LabelSet, id: 'kneeMotor'): Vector3 {
  const anchor = assembly.labelAnchors().get(id);
  if (!anchor) throw new Error(`no ${id} label in the ${set} set`);
  return anchor.getWorldPosition(new Vector3());
}

const PART_LABEL_REACH_M = 0.2;

describe('placeholder assembly', () => {
  it('offers every anchor, region and part label in both label sets', () => {
    const assembly = build();
    ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id)).toBeDefined());
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
    LABEL_SET_IDS.forEach((set) => {
      assembly.setState(stateAt(0, set));
      expect([...assembly.labelAnchors().keys()].sort()).toEqual([...PART_IDS].sort());
    });
    assembly.dispose();
  });

  it('keeps our robot inside its region and the chase target under the pelvis', () => {
    const assembly = build();
    TIMELINE.forEach((seconds) => {
      assembly.setState(stateAt(seconds));
      const pelvis = assembly.anchor('robot').getWorldPosition(new Vector3());
      expect(assembly.region('robot').containsPoint(pelvis)).toBe(true);
      expect(assembly.region('feet').containsPoint(assembly.anchor('feet').position)).toBe(true);
      expect(
        assembly.region('rightForearm').containsPoint(assembly.anchor('rightForearm').position),
      ).toBe(true);
      const { position } = assembly.chaseTarget();
      expect(position[0]).toBeCloseTo(pelvis.x, 9);
      expect(position[1]).toBe(0);
      expect(position[2]).toBeCloseTo(pelvis.z, 9);
    });
    assembly.dispose();
  });

  it('frames the bay with our hand at the seat and the awakening beside the fixture', () => {
    const assembly = build();
    assembly.setState(stateAt(FIT_KEYS.upperSeated));
    const bay = assembly.region('bay');
    expect(bay.containsPoint(assembly.anchor('bay').position)).toBe(true);
    expect(bay.containsPoint(assembly.anchor('rightHand').position)).toBe(true);
    expect(assembly.region('rightKnee').containsPoint(assembly.anchor('rightKnee').position)).toBe(
      true,
    );
    assembly.setState(stateAt(FIT_KEYS.lightOn));
    const unfinished = assembly.region('unfinished');
    expect(unfinished.containsPoint(assembly.anchor('unfinished').position)).toBe(true);
    expect(unfinished.containsPoint(assembly.anchor('unfinishedHead').position)).toBe(true);
    expect(assembly.region('awakening').intersectsBox(unfinished)).toBe(true);
    expect(assembly.region('awakening').containsPoint(assembly.anchor('head').position)).toBe(true);
    assembly.dispose();
  });

  it('moves the body labels to the unfinished robot with its label set', () => {
    const assembly = build();
    assembly.setState(stateAt(FIT_KEYS.crouched, 'walker'));
    const ours = worldOf(assembly, 'walker', 'kneeMotor');
    expect(ours.distanceTo(assembly.anchor('rightKnee').position)).toBeLessThan(2 * NEAR_M);
    assembly.setState(stateAt(FIT_KEYS.crouched, 'unfinished'));
    const theirs = worldOf(assembly, 'unfinished', 'kneeMotor');
    expect(theirs.distanceTo(assembly.anchor('bay').position)).toBeLessThan(NEAR_M);
    expect(theirs.distanceTo(ours)).toBeGreaterThan(NEAR_M);
    assembly.dispose();
  });

  it('carries the part box with the fit reading, onto the floor from a light grip', () => {
    const assembly = build();
    [FIT_KEYS.reachStart, FIT_KEYS.bump, FIT_KEYS.flexPeak].forEach((seconds) => {
      const state = stateAt(seconds, 'walker', 'miss');
      assembly.setState(state);
      const part = assembly.labelAnchors().get('spareActuator')?.getWorldPosition(new Vector3());
      const centre = new Vector3(...state.reading.fit.part.position);
      expect(part?.distanceTo(centre)).toBeLessThan(PART_LABEL_REACH_M);
    });
    const dropped = stateAt(FIT_KEYS.prePin, 'walker', 'clean', 'light');
    assembly.setState(dropped);
    expect(dropped.reading.fit.place).toBe('floor');
    const part = assembly.labelAnchors().get('spareActuator')?.getWorldPosition(new Vector3());
    expect(part?.distanceTo(new Vector3(...dropped.reading.fit.part.position))).toBeLessThan(
      PART_LABEL_REACH_M,
    );
    assembly.dispose();
  });

  it('asks for no frames while nothing eases and stands on a flat floor', () => {
    const assembly = build();
    expect(assembly.update(1 / 60, 3)).toBe(false);
    const { floorAt } = assembly;
    expect(floorAt(1, -4)).toBe(0);
    assembly.dispose();
  });
});
