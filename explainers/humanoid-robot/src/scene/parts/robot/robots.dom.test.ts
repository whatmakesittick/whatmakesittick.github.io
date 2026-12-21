import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { BufferGeometry, Material, Mesh, MeshStandardMaterial } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import { ANCHOR_IDS, LABEL_SET_IDS, PART_IDS, REGION_IDS, SEGMENT_IDS } from '../../../ids';
import type { AssemblyState, KneeReading, LabelSet, RobotReading } from '../../../ids';
import { fitAt } from '../../../model/fit';
import { poseAt } from '../../../model/motion';
import { phaseAt } from '../../../model/phases';
import { forwardKinematics } from '../../../model/skeleton';
import { unfinishedPoseAt, visorLightAt } from '../../../model/unfinished';
import { createAssembly } from '../../assembly';
import type { Assembly } from '../../assembly';

const KNEE: KneeReading = {
  angle: 0,
  actuatorLength: 0.3,
  rodExtension: 0.1,
  screwTurns: 0,
  legLoad: 0,
  pushLinkage: 0,
  pushLever: 0,
};
const VIEW = { shell: true, forces: true, cables: true, labels: true };
const CAMERA_DISTANCE_M = 3;
const FRAME_SECONDS = 1 / 30;
const TIMELINE = [0, 4.9, 11.2, 14.2, 22.25, 30];

function readingAt(seconds: number): RobotReading {
  const choices = { fit: 'clean' as const, gait: 'gen2' as const, kneeBend: null };
  const pose = poseAt(seconds, choices);
  const skeleton = forwardKinematics(pose);
  const fit = fitAt(seconds, { fit: 'clean', grip: 'right' }, skeleton);
  const unfinishedPose = unfinishedPoseAt(seconds, fit.fitted);
  const [x, y, z] = skeleton.pelvis.position;
  return {
    phase: phaseAt(seconds),
    seconds,
    choices,
    pose,
    skeleton,
    knee: KNEE,
    balance: {
      com: [x, y, z],
      cop: [x, 0, z],
      copLeft: null,
      copRight: [x, 0, z],
      leftDown: false,
      rightDown: true,
      leftShare: 0,
      groundLeft: 0,
      groundRight: 0,
      lead: 0,
    },
    grip: { holding: true, squeeze: 27, need: 18, slipping: false, partWeight: 21.6 },
    fit,
    unfinished: {
      pose: unfinishedPose,
      skeleton: forwardKinematics(unfinishedPose),
      knee: KNEE,
      light: visorLightAt(seconds, fit.fitted),
    },
    fingerClose: 1,
  };
}

function stateAt(seconds: number, labelSet: LabelSet = 'walker', share = 1, instant = true) {
  const state: AssemblyState = {
    phase: seconds,
    playing: false,
    reading: readingAt(seconds),
    view: VIEW,
    shell: { share, instant },
    labelSet,
    section: false,
    focus: 'all',
    scheme: 'dark',
  };
  return state;
}

function build(): Assembly {
  const textures = { dispose: () => undefined } as unknown as SceneTextures;
  const resources = { materials: new MaterialLibrary(), textures, camera: new Vector3() };
  return runNow(createAssembly(resources, stateAt(0)));
}

function watchDisposal(assembly: Assembly): () => number {
  const resources = new Set<BufferGeometry | Material>();
  assembly.root.traverse((object) => {
    const { geometry, material } = object as Mesh;
    if (geometry) resources.add(geometry);
    const materials = Array.isArray(material) ? material : [material];
    materials
      .filter((item): item is Material => item !== undefined)
      .filter((item) => !(item as MeshStandardMaterial).isMeshStandardMaterial)
      .forEach((item) => resources.add(item));
  });
  let disposed = 0;
  resources.forEach((resource) => resource.addEventListener('dispose', () => (disposed += 1)));
  return () => resources.size - disposed;
}

describe('humanoid robot assembly with the real robots', () => {
  it('offers every anchor, region and part label in both label sets', () => {
    const assembly = build();
    TIMELINE.forEach((seconds) => {
      LABEL_SET_IDS.forEach((set) => {
        assembly.setState(stateAt(seconds, set));
        ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id).parent).toBe(assembly.root));
        REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
        const labels = assembly.labelAnchors();
        expect([...labels.keys()].sort()).toEqual([...PART_IDS].sort());
        labels.forEach((anchor) => expect(anchor.parent).not.toBeNull());
      });
    });
    assembly.dispose();
  });

  it('puts every segment of both robots on the frozen skeleton', () => {
    const assembly = build();
    const state = stateAt(14.2);
    assembly.setState(state);
    const [walker, unfinished] = assembly.root.children[1].children;
    SEGMENT_IDS.forEach((id, i) => {
      expect(walker.children[i].position.toArray()).toEqual([
        ...state.reading.skeleton[id].position,
      ]);
      const hanging = state.reading.unfinished.skeleton[id].position;
      expect(unfinished.children[i].position.toArray()).toEqual([...hanging]);
    });
    assembly.dispose();
  });

  it('eases a shell toggle over a few frames and then asks for none', () => {
    const assembly = build();
    assembly.setState(stateAt(4, 'walker', 0, false));
    expect(assembly.update(FRAME_SECONDS, CAMERA_DISTANCE_M)).toBe(true);
    Array.from({ length: 12 }).forEach(() => assembly.update(FRAME_SECONDS, CAMERA_DISTANCE_M));
    expect(assembly.update(FRAME_SECONDS, CAMERA_DISTANCE_M)).toBe(false);
    assembly.setState(stateAt(4, 'walker', 0.5, true));
    expect(assembly.update(FRAME_SECONDS, CAMERA_DISTANCE_M)).toBe(false);
    assembly.dispose();
  });

  it('frees every geometry and own material on dispose', () => {
    const assembly = build();
    const left = watchDisposal(assembly);
    assembly.dispose();
    expect(left()).toBe(0);
  });
});
