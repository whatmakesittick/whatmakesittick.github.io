import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState } from '../ids';
import { ANCHOR_IDS, PART_IDS, REGION_IDS } from '../ids';
import { flightAt } from '../model/flight';
import { createAssembly } from './assembly';

const VIEW = { forces: true, airflow: true, cutaway: false, labels: true };

function stateAt(phase: number, playing = false): AssemblyState {
  return { phase, playing, flight: flightAt(phase, 'allSix', 0), view: VIEW, scheme: 'dark' };
}

function build() {
  const textures = { dispose: () => undefined } as unknown as SceneTextures;
  return runNow(
    createAssembly(
      { materials: new MaterialLibrary(), textures, camera: new Vector3() },
      stateAt(0),
    ),
  );
}

describe('air taxi assembly', () => {
  it('offers every anchor, region and part label', () => {
    const assembly = build();
    ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id)).toBeDefined());
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
    expect([...assembly.labelAnchors().keys()].sort()).toEqual([...PART_IDS].sort());
    assembly.dispose();
  });

  it('keeps the aircraft anchor inside its region through the flight', () => {
    const assembly = build();
    [0, 30, 60, 82, 120, 164].forEach((phase) => {
      assembly.setState(stateAt(phase));
      assembly.update(0, 50);
      const anchor = assembly.anchor('aircraft').getWorldPosition(new Vector3());
      expect(assembly.region('aircraft').containsPoint(anchor)).toBe(true);
      expect(assembly.region('forceColumn').containsBox(assembly.region('aircraft'))).toBe(true);
      expect(assembly.chaseTarget().position[0]).toBeCloseTo(anchor.x, 6);
    });
    assembly.dispose();
  });

  it('frames the left linkage and tip pod near the aircraft', () => {
    const assembly = build();
    assembly.setState(stateAt(30));
    assembly.update(0, 50);
    const aircraft = assembly.region('aircraft');
    expect(aircraft.intersectsBox(assembly.region('linkage'))).toBe(true);
    expect(aircraft.intersectsBox(assembly.region('tipPod'))).toBe(true);
    assembly.dispose();
  });

  it('frames the pad view on the aircraft, a little above it', () => {
    const assembly = build();
    assembly.setState(stateAt(0));
    assembly.update(0, 50);
    const aircraft = assembly.region('aircraft');
    const pad = assembly.region('padView');
    expect([pad.min.x, pad.max.x, pad.min.z, pad.max.z]).toEqual([
      aircraft.min.x,
      aircraft.max.x,
      aircraft.min.z,
      aircraft.max.z,
    ]);
    expect(pad.min.y).toBeGreaterThan(aircraft.min.y);
    expect(pad.min.y).toBeLessThan(aircraft.max.y);
    assembly.dispose();
  });

  it('asks for frames while playing', () => {
    const assembly = build();
    assembly.setState(stateAt(30, true));
    expect(assembly.update(1 / 60, 50)).toBe(true);
    assembly.setState(stateAt(30, false));
    expect(assembly.update(1 / 60, 50)).toBe(false);
    assembly.dispose();
  });
});
