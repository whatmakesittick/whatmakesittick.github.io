import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ANCHOR_IDS, PART_IDS, REGION_IDS } from '../ids';
import { CHASES } from '../model/chases';
import { realSeconds, unitsAtSeconds } from '../model/timeMap';
import { createAssembly } from './assembly';
import { deriveAssemblyState } from './assemblyState';

const VIEW = { labels: true, pulses: false, sound: false };

function stateAt(phase: number, playing = false, body: 'skin' | 'organs' | 'bones' = 'skin') {
  return deriveAssemblyState({
    phase,
    playing,
    body,
    view: VIEW,
    probeDepthM: null,
    noseStep: null,
  });
}

function build(phase = 0) {
  return runNow(createAssembly({ materials: new MaterialLibrary() }, stateAt(phase)));
}

describe('placeholder assembly', () => {
  it('has an anchor for every part, anchor id and region', () => {
    const assembly = build();
    PART_IDS.forEach((id) => expect(assembly.labelAnchors().has(id)).toBe(true));
    ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id)).toBeDefined());
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
    assembly.dispose();
  });

  it('sinks the whale with the dive', () => {
    const assembly = build();
    assembly.setState(stateAt(300));
    expect(assembly.anchor('whale').position.y).toBeLessThan(-100);
    assembly.dispose();
  });

  it('moves on its own only while playing', () => {
    const assembly = build(300);
    expect(assembly.update(0.1, 10)).toBe(false);
    assembly.setState(stateAt(300, true));
    expect(assembly.update(0.1, 10)).toBe(true);
    assembly.dispose();
  });

  it('shows a deterministic frame after a paused seek', () => {
    const a = build(300);
    const b = build(300);
    a.setState(stateAt(300, true));
    a.update(1.7, 10);
    a.setState(stateAt(300, false));
    a.setState(stateAt(500));
    b.setState(stateAt(500));
    expect(a.anchor('whale').rotation.z).toBeCloseTo(b.anchor('whale').rotation.z, 9);
    a.dispose();
    b.dispose();
  });

  it('keeps the stroke steady across a pause', () => {
    const assembly = build(300);
    assembly.setState(stateAt(300, true));
    assembly.update(1.7, 10);
    const before = assembly.anchor('whale').rotation.z;
    assembly.setState(stateAt(300, false));
    expect(assembly.anchor('whale').rotation.z).toBeCloseTo(before, 9);
    assembly.dispose();
  });

  it('offers the squid only in a chase', () => {
    const assembly = build(0);
    expect(assembly.chaseTarget()).toBeNull();
    const units = unitsAtSeconds(CHASES[2].buzzStartS + 2);
    assembly.setState(stateAt(units));
    expect(assembly.chaseTarget()).not.toBeNull();
    expect(realSeconds(units)).toBeGreaterThan(CHASES[2].buzzStartS);
    assembly.dispose();
  });

  it('hides the nose organs in the skin view and shows them inside', () => {
    const assembly = build(500);
    const lips = assembly.labelAnchors().get('phonicLips');
    expect(lips?.visible).toBe(false);
    assembly.setState(stateAt(500, false, 'organs'));
    expect(lips?.visible).toBe(true);
    assembly.dispose();
  });
});
