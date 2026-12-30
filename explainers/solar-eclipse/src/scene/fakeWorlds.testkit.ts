import { DirectionalLight, Group, Object3D } from 'three';
import { vi } from 'vitest';
import type { AssemblyState, CameraView, SightId } from '../ids';
import type { World } from './worlds';

export interface FakeWorld extends World<unknown, CameraView> {
  readonly sunLight: DirectionalLight;
  readonly views: CameraView[];
  readonly readings: unknown[];
}

type Reading = AssemblyState['space'] | AssemblyState['ground'] | AssemblyState['sun'];

export function fakeWorlds() {
  const opened = new Map<SightId, FakeWorld>();
  const dressed = vi.fn();
  const gate = {
    failing: false,
    noRim: false,
    noPictures: false,
    hold: null as Promise<void> | null,
  };
  const loadRim = vi.fn(async () => {
    if (gate.noRim) throw new Error('no rim');
    return { heights: new Float32Array(720) };
  });
  const loadSpaceMaps = vi.fn(async () => {
    if (gate.noPictures) throw new Error('no pictures');
    return {};
  });

  const open =
    (sight: SightId) =>
    async (_resources: unknown, first: Reading, view: CameraView, rim?: Promise<unknown>) => {
      await rim;
      if (gate.failing) throw new Error('no connection');
      await gate.hold;
      return (function* () {
        yield;
        const root = new Group();
        const part = new Object3D();
        root.add(part);
        const [views, readings] = [[view], [first] as unknown[]];
        const world: FakeWorld & { dress(): Generator<void, void> } = {
          root,
          views,
          readings,
          sunLight: new DirectionalLight(),
          setState: (reading, next) => {
            views.push(next);
            readings.push(reading);
          },
          update: vi.fn(() => false),
          labelAnchors: () => new Map([[sight === 'space' ? 'spot' : 'corona', part]]),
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
    };

  const module = {
    openSpace: open('space'),
    openGround: open('ground'),
    openSun: open('sun'),
    loadSpaceMaps,
    loadRim,
  };
  return { module, opened, dressed, gate };
}
