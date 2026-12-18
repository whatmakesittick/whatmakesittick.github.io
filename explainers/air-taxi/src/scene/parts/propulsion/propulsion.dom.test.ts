import { InstancedMesh, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId, PropellerSetId, ViewOptions } from '../../../ids';
import { flightAt } from '../../../model/flight';
import { INBOARD_JOINT, TAIL_POD, TIP_POD, hubAt } from '../../../model/layout';
import type { PartContext } from '../context';
import { buildPropulsion } from '.';

const VIEW: ViewOptions = { forces: false, airflow: false, cutaway: false, labels: true };
const FRAME = 1 / 30;

function context(): PartContext {
  const texture = new Texture();
  return {
    materials: new MaterialLibrary(),
    textures: { dot: texture, glow: texture, shadow: texture, dispose: () => {} } as SceneTextures,
    tracker: new ResourceTracker(),
    environment: null,
    invalidate: () => {},
    scheme: 'dark',
    software: false,
  };
}

function build() {
  const parts = context();
  return { parts, propulsion: runNow(buildPropulsion(parts)) };
}

const flight = (phase: number, props: PropellerSetId = 'allSix') => flightAt(phase, props, 0);

describe('propulsion part', () => {
  it('puts every disc on its hub from the model', () => {
    const { propulsion } = build();
    [10, 30, 80].forEach((phase) => {
      const reading = flight(phase);
      propulsion.update(reading, VIEW, 0, false);
      propulsion.discFrames().forEach((frame, i) => {
        const hub = hubAt(frame.station, reading.podTilt[i]);
        frame.centre.forEach((value, k) => expect(value).toBeCloseTo(hub[k], 2));
      });
    });
  });

  it('is still when paused and moves only while two propellers stop', () => {
    const { propulsion } = build();
    expect(propulsion.update(flight(80), VIEW, FRAME, false)).toBe(false);
    expect(propulsion.update(flight(80), VIEW, FRAME, false)).toBe(false);
    expect(propulsion.update(flight(80, 'twoStopped'), VIEW, FRAME, false)).toBe(true);
    let settled = false;
    for (let i = 0; i < 60 && !settled; i += 1) {
      settled = !propulsion.update(flight(80, 'twoStopped'), VIEW, FRAME, false);
    }
    expect(settled).toBe(true);
  });

  it('keeps the part labels outside the right side pods at every tilt', () => {
    const { propulsion } = build();
    const outboard: readonly [PartId, number][] = [
      ['wingtipPod', TIP_POD.hinge[2]],
      ['tailPod', TAIL_POD.hinge[2]],
      ['inboardPod', INBOARD_JOINT[2]],
      ['linkage', INBOARD_JOINT[2]],
      ['motor', INBOARD_JOINT[2]],
      ['propeller', TIP_POD.hinge[2]],
    ];
    [10, 30, 80].forEach((phase) => {
      propulsion.update(flight(phase), VIEW, 0, false);
      propulsion.group.updateMatrixWorld(true);
      outboard.forEach(([id, hinge]) => {
        const at = propulsion.labels.get(id)?.getWorldPosition(new Vector3());
        expect(at?.z).toBeGreaterThan(hinge + 0.1);
      });
    });
  });

  it('shows the cutaway internals and disposes cleanly', () => {
    const { parts, propulsion } = build();
    propulsion.update(flight(30), { ...VIEW, cutaway: true }, 0, false);
    let shown = 0;
    propulsion.group.traverseVisible(() => (shown += 1));
    propulsion.update(flight(30), VIEW, 0, false);
    let hidden = 0;
    propulsion.group.traverseVisible(() => (hidden += 1));
    expect(shown).toBeGreaterThan(hidden);
    const blades = propulsion.group.children.filter((child) => child instanceof InstancedMesh);
    expect(blades.length).toBeGreaterThanOrEqual(2);
    propulsion.dispose();
    parts.tracker.dispose();
  });
});
