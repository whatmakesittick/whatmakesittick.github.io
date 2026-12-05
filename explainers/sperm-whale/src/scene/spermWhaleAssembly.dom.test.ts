import { describe, expect, it, vi } from 'vitest';
import { Euler, Group, Mesh, Quaternion, Texture, Vector3 } from 'three';
import type { Material, Object3D, BufferGeometry, InstancedMesh } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import { ANCHOR_IDS, PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, BodyId, ViewOptions } from '../ids';
import { CHASES } from '../model/chases';
import { blowTimes, exitPoint } from '../model/dive';
import { MOMENTS } from '../model/moments';
import { CYCLE_UNITS } from '../model/playback';
import { unitsAtSeconds } from '../model/timeMap';
import type { Assembly, AnatomyLoader, AssemblyResources } from './assembly';
import { deriveAssemblyState } from './assemblyState';
import { EULER_ORDER } from './pose';
import type { Anatomy, WhaleBodyPose } from './parts/contracts';
import { decodeWhaleMesh } from './parts/whale/meshData';
import { Whale } from './parts/whale/whale';
import { whaleMeshData } from './parts/whale/whaleMesh.data';
import { createSpermWhaleAssembly } from './spermWhaleAssembly';

const VIEW: ViewOptions = { labels: true, pulses: false, sound: false, music: false };
const MESH = decodeWhaleMesh(whaleMeshData);
const JUST_BEFORE_WRAP = CYCLE_UNITS - 1e-7;
const WRAP_POSE_DIGITS = 2;
const BREATH_PEAK_S = 1.2;
const CAMERA_ABOVE = new Vector3(0, 30, 0);
const CAMERA_BELOW = new Vector3(0, -30, 0);
const PRECOMPILE_LIMIT_MS = 1500;

function stateAt(
  phase: number,
  playing = false,
  body: BodyId = 'skin',
  view: Partial<ViewOptions> = {},
): AssemblyState {
  return deriveAssemblyState({
    phase,
    playing,
    body,
    view: { ...VIEW, ...view },
    probeDepthM: null,
    noseStep: null,
  });
}

function resources(): AssemblyResources {
  return {
    materials: new MaterialLibrary(),
    textures: {
      dot: new Texture(),
      glow: new Texture(),
      shadow: new Texture(),
      dispose: () => {},
    } as SceneTextures,
    mesh: MESH,
  };
}

function fakeAnatomy() {
  return {
    group: new Group(),
    setView: vi.fn<(view: BodyId) => void>(),
    setSqueeze: () => {},
    setNoseStep: () => {},
    setPlaying: () => {},
    update: () => false,
    anchor: () => null,
    dispose: () => {},
  } satisfies Anatomy;
}

function withAnatomy(compile?: (object: Object3D) => Promise<unknown>) {
  const anatomy = fakeAnatomy();
  const invalidate = vi.fn();
  const loadAnatomy: AnatomyLoader = () => Promise.resolve(anatomy);
  const assembly = runNow(
    createSpermWhaleAssembly({ ...resources(), loadAnatomy, invalidate }, stateAt(500)),
  );
  if (compile) assembly.warmUp?.(compile);
  assembly.setState(stateAt(500, false, 'organs'));
  return { assembly, anatomy, invalidate };
}

function build(phase = 0): Assembly {
  const scene = new Group();
  const assembly = runNow(createSpermWhaleAssembly(resources(), stateAt(phase)));
  scene.add(assembly.root);
  return assembly;
}

function worldPoints(assembly: Assembly): Vector3[] {
  assembly.root.updateMatrixWorld(true);
  const objects: Object3D[] = [
    ...assembly.labelAnchors().values(),
    ...ANCHOR_IDS.map((id) => assembly.anchor(id)),
  ];
  assembly.root.traverse((object) => {
    if (object instanceof Mesh && object.frustumCulled) objects.push(object);
  });
  return objects.map((object) => object.getWorldPosition(new Vector3()));
}

function skinPositions(assembly: Assembly): number[] {
  const skin = assembly.root.getObjectByName('mother-skin') as Mesh;
  return Array.from(skin.geometry.getAttribute('position').array as Float32Array);
}

function expectSamePoints(a: Vector3[], b: Vector3[], shift = new Vector3()): void {
  expect(a.length).toBe(b.length);
  a.forEach((point, index) => {
    const moved = point.clone().add(shift);
    expect(moved.distanceTo(b[index])).toBeLessThan(1e-3);
  });
}

describe('sperm whale assembly', () => {
  it('keeps the frozen assembly shape', () => {
    const factory: (resources: AssemblyResources, state: AssemblyState) => Steps<Assembly> =
      createSpermWhaleAssembly;
    const assembly = runNow(factory(resources(), stateAt(0)));
    expect(assembly.root).toBeInstanceOf(Group);
    expect(typeof assembly.warmUp).toBe('function');
    assembly.dispose();
  });

  it('has every label anchor, anchor and region', () => {
    const assembly = build(300);
    expect(assembly.labelAnchors().size).toBe(PART_IDS.length);
    PART_IDS.forEach((id) => expect(assembly.labelAnchors().get(id)).toBeDefined());
    ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id)).toBeDefined());
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
    assembly.dispose();
  });

  it('turns her body with the frozen pose', () => {
    const state = stateAt(unitsAtSeconds(CHASES[4].captureS + 1));
    const assembly = build(state.phase);
    const body = assembly.root.getObjectByName('body') as Object3D;
    assembly.root.updateMatrixWorld(true);
    const { dive } = state;
    const frozen = new Quaternion().setFromEuler(
      new Euler(dive.rollRad, -dive.headingRad, dive.pitchRad, EULER_ORDER),
    );
    const actual = body.getWorldQuaternion(new Quaternion());
    expect(Math.abs(actual.dot(frozen))).toBeGreaterThan(0.999);
    expect(Math.abs(dive.rollRad)).toBeGreaterThan(1);
    assembly.dispose();
  });

  it('puts the blowhole on her left, clear of the water when she blows, and the jaw below', () => {
    const assembly = build(unitsAtSeconds(blowTimes()[5] + BREATH_PEAK_S));
    assembly.root.updateMatrixWorld(true);
    const whale = assembly.anchor('whale').getWorldPosition(new Vector3());
    const blowhole = assembly.labelAnchors().get('blowhole')?.getWorldPosition(new Vector3());
    const jaw = assembly.labelAnchors().get('lowerJaw')?.getWorldPosition(new Vector3());
    expect(blowhole && blowhole.z - whale.z).toBeLessThan(0);
    expect(blowhole && blowhole.y).toBeGreaterThan(0);
    expect(jaw && jaw.y - whale.y).toBeLessThan(-0.3);
    assembly.dispose();
  });

  it('moves on its own exactly while playing', () => {
    const assembly = build(300);
    expect(assembly.update(0.1, CAMERA_BELOW)).toBe(false);
    assembly.setState(stateAt(300, true));
    expect(assembly.update(0.1, CAMERA_BELOW)).toBe(true);
    assembly.setState(stateAt(300, false));
    expect(assembly.update(0.1, CAMERA_BELOW)).toBe(false);
    assembly.dispose();
  });

  it('changes nothing while paused', () => {
    const assembly = build(500);
    const before = worldPoints(assembly);
    const skin = skinPositions(assembly);
    assembly.update(0.5, CAMERA_BELOW);
    assembly.update(0.5, CAMERA_BELOW);
    expectSamePoints(before, worldPoints(assembly));
    expect(skinPositions(assembly)).toEqual(skin);
    assembly.dispose();
  });

  it('shows the same paused frame after a seek, whatever played before', () => {
    const a = build(300);
    const b = build(300);
    a.setState(stateAt(300, true, 'skin', { pulses: true }));
    a.update(1.7, CAMERA_BELOW);
    a.update(0.9, CAMERA_BELOW);
    a.setState(stateAt(300, false, 'skin', { pulses: true }));
    const hunt = unitsAtSeconds(CHASES[5].buzzStartS + 2);
    a.setState(stateAt(hunt, false, 'skin', { pulses: true }));
    b.setState(stateAt(hunt, false, 'skin', { pulses: true }));
    expectSamePoints(worldPoints(a), worldPoints(b));
    expect(skinPositions(a)).toEqual(skinPositions(b));
    a.dispose();
    b.dispose();
  });

  it('keeps her still across a pause', () => {
    const assembly = build(300);
    assembly.setState(stateAt(300, true));
    assembly.update(1.7, CAMERA_BELOW);
    const before = worldPoints(assembly);
    assembly.setState(stateAt(300, false));
    expectSamePoints(before, worldPoints(assembly));
    assembly.dispose();
  });

  it('jumps everything by the drift at the loop cut and changes nothing else', () => {
    let latest: WhaleBodyPose | null = null;
    const spy = vi.spyOn(Whale.prototype, 'setBodyPose').mockImplementation(function (
      this: Whale,
      pose: WhaleBodyPose,
    ) {
      if (this.root.name === 'mother') latest = pose;
    });
    const before = build(JUST_BEFORE_WRAP);
    const last = latest as unknown as WhaleBodyPose;
    const after = build(0);
    const first = latest as unknown as WhaleBodyPose;
    spy.mockRestore();
    const exit = exitPoint();
    expectSamePoints(worldPoints(before), worldPoints(after), new Vector3(-exit.x, 0, -exit.z));
    (Object.keys(first) as (keyof WhaleBodyPose)[])
      .filter((key) => key !== 'strokePhase')
      .forEach((key) => expect(last[key]).toBeCloseTo(first[key], WRAP_POSE_DIGITS));
    expect(first.strokeAmplitude).toBe(0);
    expect(Math.hypot(exit.x, exit.z)).toBeGreaterThan(2000);
    before.dispose();
    after.dispose();
  });

  it('offers the squid only in a chase and gone after the capture', () => {
    const assembly = build(0);
    expect(assembly.chaseTarget()).toBeNull();
    expect(assembly.labelAnchors().get('squid')?.visible).toBe(false);
    assembly.setState(stateAt(unitsAtSeconds(CHASES[2].buzzStartS + 2)));
    expect(assembly.chaseTarget()).toBe(assembly.anchor('squid'));
    assembly.setState(stateAt(unitsAtSeconds(CHASES[2].captureS + 0.5)));
    expect(assembly.chaseTarget()).toBeNull();
    assembly.dispose();
  });

  it('shows the click rings and their echoes only when asked', () => {
    const units = unitsAtSeconds(CHASES[1].approachStartS + 20);
    const assembly = build(units);
    const clicks = assembly.root.getObjectByName('clicks') as InstancedMesh;
    expect(clicks.visible).toBe(false);
    assembly.setState(stateAt(units, false, 'skin', { pulses: true }));
    expect(clicks.visible).toBe(true);
    expect(clicks.count).toBeGreaterThan(0);
    assembly.dispose();
  });

  it('shows each part only in the body views where it exists', () => {
    const assembly = build(500);
    const lips = assembly.labelAnchors().get('phonicLips');
    const skull = assembly.labelAnchors().get('skull');
    expect(lips?.visible).toBe(false);
    assembly.setState(stateAt(500, false, 'organs'));
    expect(lips?.visible).toBe(true);
    expect(skull?.visible).toBe(false);
    assembly.setState(stateAt(500, false, 'bones'));
    expect(skull?.visible).toBe(true);
    assembly.dispose();
  });

  it('shows the anatomy once it is built, even without a shader compile', async () => {
    const { assembly, anatomy, invalidate } = withAnatomy();
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled());
    expect(anatomy.setView).toHaveBeenLastCalledWith('organs');
    assembly.dispose();
  });

  it('shows the anatomy when the shader compile fails', async () => {
    const { assembly, anatomy, invalidate } = withAnatomy(() => Promise.reject(new Error('lost')));
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled());
    expect(anatomy.setView).toHaveBeenLastCalledWith('organs');
    assembly.dispose();
  });

  it('stops waiting for a shader compile that never ends', async () => {
    vi.useFakeTimers();
    try {
      const { assembly, anatomy, invalidate } = withAnatomy(() => new Promise(() => {}));
      await vi.advanceTimersByTimeAsync(PRECOMPILE_LIMIT_MS - 1);
      expect(invalidate).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(invalidate).toHaveBeenCalled();
      expect(anatomy.setView).toHaveBeenLastCalledWith('organs');
      assembly.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('hides a label from above once her body there has faded, never from below', () => {
    const assembly = build(500);
    const blowhole = assembly.labelAnchors().get('blowhole') as Object3D;
    assembly.update(0, CAMERA_ABOVE);
    expect(blowhole.visible).toBe(false);
    assembly.update(0, CAMERA_BELOW);
    expect(blowhole.visible).toBe(true);
    assembly.dispose();
  });

  it('hides a label in the see-through views too once the water has hidden that part', () => {
    const assembly = build(500);
    assembly.setState(stateAt(500, false, 'organs'));
    const blowhole = assembly.labelAnchors().get('blowhole') as Object3D;
    assembly.update(0, CAMERA_ABOVE);
    expect(blowhole.visible).toBe(false);
    assembly.update(0, CAMERA_BELOW);
    expect(blowhole.visible).toBe(true);
    assembly.dispose();
  });

  it('keeps a label at the surface seen from above in the see-through views', () => {
    const assembly = build(0);
    assembly.setState(stateAt(0, false, 'organs'));
    const blowhole = assembly.labelAnchors().get('blowhole') as Object3D;
    assembly.update(0, CAMERA_ABOVE);
    expect(blowhole.visible).toBe(true);
    assembly.dispose();
  });

  it('keeps a label at the surface seen from above', () => {
    const assembly = build(0);
    const blowhole = assembly.labelAnchors().get('blowhole') as Object3D;
    assembly.update(0, CAMERA_ABOVE);
    expect(blowhole.visible).toBe(true);
    assembly.dispose();
  });

  it('draws a blow from the scrubber alone', () => {
    const units = MOMENTS.firstBlow;
    const a = build(units);
    const blow = a.root.getObjectByName('blow') as Object3D;
    expect(blow.visible).toBe(true);
    a.dispose();
  });

  it('frees everything it made', () => {
    const assembly = build(500);
    const freed = new Set<BufferGeometry | Material>();
    const made = new Set<BufferGeometry | Material>();
    assembly.root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const material = object.material as Material;
      [object.geometry as BufferGeometry, material].forEach((resource) => {
        made.add(resource);
        resource.addEventListener('dispose', () => freed.add(resource));
      });
    });
    assembly.dispose();
    expect(assembly.root.parent).toBeNull();
    expect(made.size).toBeGreaterThan(0);
    made.forEach((resource) => expect(freed.has(resource)).toBe(true));
  });
});
