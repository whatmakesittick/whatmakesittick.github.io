import { Group, Object3D } from 'three';
import { vi } from 'vitest';
import type { AssemblyState, PartId, SightId } from '../ids';
import type { World } from './worlds';

export interface FakeWorld extends World {
  readonly states: AssemblyState[];
}

const NAMED_PART: Readonly<Record<SightId, PartId>> = {
  ground: 'arc',
  orbit: 'oval',
  field: 'earth',
};

export function fakeWorlds() {
  const opened = new Map<SightId, FakeWorld>();
  const dressed = vi.fn();
  const gate = { failing: false, noStars: false, hold: null as Promise<void> | null };
  const loadStars = vi.fn(async () => {
    if (gate.noStars) throw new Error('no stars');
    return {};
  });

  const open = (sight: SightId) =>
    vi.fn(async (_resources: unknown, first: AssemblyState) => {
      if (gate.failing) throw new Error('no connection');
      await gate.hold;
      return (function* () {
        yield;
        const root = new Group();
        const part = new Object3D();
        root.add(part);
        const states = [first];
        const world: FakeWorld & { dress(): Generator<void, void> } = {
          root,
          states,
          setState: (state) => void states.push(state),
          update: vi.fn(() => false),
          labelAnchors: () => new Map([[NAMED_PART[sight], part]]),
          warmUp: (compile) => compile(part),
          dispose: vi.fn(),
          *dress() {
            yield;
            dressed();
          },
        };
        opened.set(sight, world);
        return world;
      })();
    });

  const module = {
    openGround: open('ground'),
    openOrbit: open('orbit'),
    openField: open('field'),
    loadStars,
  };
  return { module, opened, dressed, gate };
}
