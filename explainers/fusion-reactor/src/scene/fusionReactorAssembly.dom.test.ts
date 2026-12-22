import { Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ANCHOR_IDS, PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, EndingId, ViewOptions } from '../ids';
import { pairAt, reactionAt, shotAt } from '../model';
import type { Assembly } from './assembly';
import { composeFusionReactor } from './fusionReactorAssembly';
import { FLASHES_NAME } from './parts/flashes';

const AT_REST_S = 5;
const BURN = 22;
const ALL: ViewOptions = {
  magnets: true,
  plasma: true,
  fieldLines: true,
  particles: true,
  labels: true,
};

function stateAt(
  phase: number,
  overrides: Partial<AssemblyState> = {},
  ending: EndingId = 'clean',
): AssemblyState {
  const choices = { twist: null, ending };
  const shot = shotAt(phase, choices);
  return {
    phase,
    temperature: null,
    shot,
    pair: pairAt(phase, choices),
    reaction: reactionAt(phase, shot.fusionPower),
    machine: 'half',
    openingRun: 0,
    view: ALL,
    ...overrides,
  };
}

function isShown(object: Object3D | undefined): boolean {
  for (let at: Object3D | null = object ?? null; at; at = at.parent) {
    if (!at.visible) return false;
  }
  return object !== undefined;
}

let assembly: Assembly;
const camera = new Vector3(0, 0, 20);

function build(state: AssemblyState): Assembly {
  const materials = new MaterialLibrary();
  assembly = runNow(composeFusionReactor({ materials, camera }, state));
  return assembly;
}

function label(id: (typeof PART_IDS)[number]): Object3D | undefined {
  return assembly.labelAnchors().get(id);
}

function flashes(): Object3D | undefined {
  return assembly.root.getObjectByName(FLASHES_NAME);
}

function placeOf(object: Object3D | undefined): readonly number[] {
  return object?.getWorldPosition(new Vector3()).toArray() ?? [];
}

afterEach(() => {
  vi.unstubAllGlobals();
  assembly.dispose();
  camera.set(0, 0, 20);
});

describe('fusion reactor assembly', () => {
  it('has every label, anchor and region of the contract', () => {
    build(stateAt(0));
    PART_IDS.forEach((id) => expect(label(id)).toBeDefined());
    ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id)).not.toBe(assembly.root));
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
  });

  it('asks for frames only while something eases', () => {
    const parted = { machine: 'parted' } as const;
    build(stateAt(0, parted));
    expect(assembly.update(1)).toBe(true);
    expect(assembly.update(AT_REST_S)).toBe(false);
    assembly.setState(stateAt(10, parted));
    expect(assembly.update(0.1)).toBe(false);
    assembly.setState(stateAt(0, { ...parted, openingRun: 1 }));
    expect(assembly.update(0.1)).toBe(true);
  });

  it('takes the near half away at once and moves its labels to the far half', () => {
    build(stateAt(12, { machine: 'closed', view: { ...ALL, magnets: false, particles: false } }));
    assembly.update(AT_REST_S);
    assembly.setState(stateAt(BURN));
    expect(assembly.update(0)).toBe(false);
    expect(isShown(label('ion'))).toBe(false);
    for (const id of ['magnets', 'vessel', 'wall', 'ringCoils', 'ports'] as const) {
      expect(isShown(label(id))).toBe(true);
      expect(placeOf(label(id))[0]).toBeLessThanOrEqual(1e-6);
    }
  });

  it('hides a label with its part', () => {
    build(stateAt(BURN, { machine: 'closed', view: { ...ALL, magnets: false, plasma: false } }));
    for (const id of ['magnets', 'solenoid', 'cryostat', 'ringCoils', 'plasma', 'legs'] as const) {
      expect(isShown(label(id))).toBe(false);
    }
    expect(isShown(label('wall'))).toBe(true);
    assembly.setState(stateAt(BURN, { view: { ...ALL, particles: false, fieldLines: false } }));
    for (const id of ['ion', 'electron', 'helium', 'neutron', 'fieldLine'] as const) {
      expect(isShown(label(id))).toBe(false);
    }
  });

  it('fades the followed pair out of the meeting and back', () => {
    build(stateAt(BURN, { machine: 'parted' }));
    assembly.update(AT_REST_S);
    expect(isShown(label('ion'))).toBe(true);
    assembly.setState(stateAt(BURN));
    expect(isShown(label('ion'))).toBe(true);
    expect(assembly.update(0.1)).toBe(true);
    assembly.update(1);
    assembly.update(AT_REST_S);
    expect(isShown(label('ion'))).toBe(false);
    expect(isShown(label('neutron'))).toBe(true);
    expect(assembly.update(0.1)).toBe(false);
  });

  it('stands open at once for readers who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    build(stateAt(0, { machine: 'parted' }));
    const parted = placeOf(label('vessel'));
    expect(assembly.update(1)).toBe(false);
    expect(placeOf(label('vessel'))).toEqual(parted);
    assembly.setState(stateAt(0, { machine: 'closed' }));
    expect(placeOf(label('vessel'))).not.toEqual(parted);
    expect(assembly.update(1)).toBe(false);
    assembly.setState(stateAt(0, { machine: 'parted', openingRun: 1 }));
    expect(placeOf(label('vessel'))).toEqual(parted);
    expect(assembly.update(1)).toBe(false);
  });

  it('gives the same picture after scrubbing back', () => {
    build(stateAt(BURN));
    assembly.update(1);
    assembly.update(AT_REST_S);
    const before = PART_IDS.map((id) => [isShown(label(id)), ...placeOf(label(id))]);
    assembly.setState(stateAt(35, {}, 'disruption'));
    assembly.update(1);
    assembly.setState(stateAt(BURN));
    assembly.update(1);
    expect(PART_IDS.map((id) => [isShown(label(id)), ...placeOf(label(id))])).toEqual(before);
  });

  it('builds the chamber round a camera that stands inside the ring', () => {
    const view = { ...ALL, magnets: false, fieldLines: false, particles: false };
    build(stateAt(12, { machine: 'closed', view }));
    expect(isShown(label('vessel'))).toBe(true);
    camera.set(2.28, 0.25, 0.75);
    assembly.update(0);
    expect(isShown(label('vessel'))).toBe(false);
    expect(isShown(label('wall'))).toBe(true);
  });

  it('shows the flashes inside the chamber or while a temperature is chosen', () => {
    const closed = { machine: 'closed' } as const;
    build(stateAt(BURN, { machine: 'parted' }));
    assembly.update(AT_REST_S);
    expect(isShown(flashes())).toBe(false);
    assembly.setState(stateAt(BURN, { machine: 'parted', temperature: 200 }));
    expect(isShown(flashes())).toBe(true);
    camera.set(2.28, 0.25, 0.75);
    assembly.setState(stateAt(BURN, closed));
    expect(isShown(flashes())).toBe(true);
    assembly.setState(stateAt(2, closed));
    expect(isShown(flashes())).toBe(false);
  });

  it('keeps the flashes running only while a temperature is chosen', () => {
    build(stateAt(BURN));
    assembly.update(1);
    assembly.update(AT_REST_S);
    expect(assembly.update(0.1)).toBe(false);
    assembly.setState(stateAt(BURN, { temperature: 100 }));
    expect(assembly.update(0.1)).toBe(true);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(assembly.update(0.1)).toBe(false);
  });
});
