import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mesh, ShaderMaterial } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import type { TornadoInputs } from '../ids';
import { OPENING, REST_UNITS, assemblyStateOf } from '../model';
import type { Assembly } from './assembly';
import { composeTornado, prairieSurroundings } from './tornadoAssembly';

const FRAME = 0.05;
const DISTANCE = 1000;
const LONG_ENOUGH = 200;

let assembly: Assembly;

function stateOf(change: Partial<TornadoInputs>) {
  const inputs = { ...OPENING, ...change };
  return assemblyStateOf(inputs, REST_UNITS[inputs.preset]);
}

async function build(change: Partial<TornadoInputs>, stillness = false): Promise<void> {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: true,
    small: false,
    stillness,
    film: { simplify: () => false, enrich: () => false },
  };
  assembly = runNow(composeTornado(resources, await prairieSurroundings(), stateOf(change)));
}

function part(name: string): Mesh {
  const found = assembly.root.getObjectByName(name);
  if (!found) throw new Error(`Nothing called ${name}`);
  return found as Mesh;
}

function valueOf(name: string): number {
  const { uniforms } = part('clouds').material as ShaderMaterial;
  return uniforms[name].value as number;
}

function frames(count: number, playing: boolean): void {
  for (let frame = 0; frame < count; frame += 1) assembly.update(FRAME, DISTANCE, playing);
}

afterEach(() => assembly.dispose());

describe('the scene of the tornado', () => {
  it('runs the storm in quick motion from afar and the tornado at its own speed', async () => {
    await build({ preset: 'storm' });
    const before = [valueOf('uStormTime'), valueOf('uTime')];
    frames(10, true);
    expect(valueOf('uStormTime') - before[0]).toBeCloseTo(15, 3);
    expect(valueOf('uTime') - before[1]).toBeCloseTo(0.5, 3);
  });

  it('eases to a new state while it is paused and then rests', async () => {
    await build({ preset: 'storm' });
    const { clouds } = OPENING.view;
    assembly.setState(stateOf({ view: { ...OPENING.view, clouds: !clouds } }));
    expect(assembly.update(FRAME, DISTANCE, false)).toBe(true);
    expect(valueOf('uGlass')).toBeGreaterThan(0);
    expect(valueOf('uGlass')).toBeLessThan(0.5);
    frames(LONG_ENOUGH, false);
    expect(valueOf('uGlass')).toBe(1);
    expect(assembly.update(FRAME, DISTANCE, false)).toBe(false);
  });

  it('stands still for readers who want no motion', async () => {
    await build({ preset: 'inside' }, true);
    const before = valueOf('uTime');
    expect(assembly.update(FRAME, DISTANCE, true)).toBe(false);
    expect(valueOf('uTime')).toBe(before);
  });

  it('draws the streams only with the air switched on', async () => {
    await build({ preset: 'funnel' });
    expect(isShown(part('streams'))).toBe(false);
    assembly.setState(stateOf({ preset: 'funnel', view: { ...OPENING.view, air: true } }));
    frames(LONG_ENOUGH, false);
    expect(isShown(part('streams'))).toBe(true);
  });

  it('keeps a flat land when the heights cannot be loaded', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.resetModules();
    vi.doMock('./geometry/prairie', async (original) => ({
      ...(await original<object>()),
      loadGrids: () => Promise.reject(new Error('offline')),
    }));
    const { prairieSurroundings: lonely } = await import('./tornadoAssembly');
    const { landAt } = await lonely();
    expect(landAt(900, -400)).toBe(0);
    expect(warn).toHaveBeenCalledOnce();
    vi.doUnmock('./geometry/prairie');
    warn.mockRestore();
    await build({});
  });
});
