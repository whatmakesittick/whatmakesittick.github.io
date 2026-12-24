import { Group } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runNow } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import type { DetailPart, Shot } from './parts/detail';
import { assemblyResources, assemblyStateAt } from './testing';

const FRAME_S = 0.05;
const WALLS_OPEN_S = 0.8;
const SHOT: Shot = { metresToTarget: 10, hidesRepair: false };

function part(name: string): DetailPart {
  const root = new Group();
  root.name = name;
  return {
    root,
    labels: new Map(),
    setState: vi.fn(),
    update: vi.fn(() => false),
    dispose: vi.fn(),
  };
}

function builderOf(detail: DetailPart) {
  return vi.fn(function* (): Steps<DetailPart> {
    yield;
    return detail;
  });
}

describe('the late parts of the station', () => {
  const inside = part('inside');
  const site = part('site');
  let resources: ReturnType<typeof assemblyResources>;
  let assembly: Assembly;

  const framesOfOpening = (): number => {
    let frames = 0;
    while (assembly.update(FRAME_S, SHOT)) frames += 1;
    return frames;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resources = assemblyResources();
    assembly = runNow(createAssembly(resources, assemblyStateAt('box', 17)));
  });

  it('are never built once the station is gone', async () => {
    const [buildInside, buildSite] = [builderOf(inside), builderOf(site)];
    const added = [
      assembly.addDetail('inside', buildInside),
      assembly.addDetail('site', buildSite),
    ];
    await Promise.resolve();
    expect(buildInside).toHaveBeenCalledOnce();
    assembly.dispose();
    await Promise.all(added);
    expect(inside.dispose).toHaveBeenCalledOnce();
    expect(buildSite).not.toHaveBeenCalled();
    await assembly.addDetail('site', buildSite);
    expect(buildSite).not.toHaveBeenCalled();
  });

  it('come in one by one, and the second one survives a failure of the first', async () => {
    const broken = vi.fn(function* (): Steps<DetailPart> {
      yield;
      throw new Error('broken');
    });
    const failed = assembly.addDetail('inside', broken);
    const added = assembly.addDetail('site', builderOf(site));
    await expect(failed).rejects.toThrow('broken');
    await added;
    expect(assembly.root.getObjectByName('site')).toBe(site.root);
  });

  it('keep the walls closed until there is something to see behind them', async () => {
    await assembly.addDetail('site', builderOf(site));
    expect(framesOfOpening()).toBe(0);
    await assembly.addDetail('inside', builderOf(inside));
    expect(framesOfOpening()).toBe(WALLS_OPEN_S / FRAME_S);
  });

  it('cast their shadow as soon as they are there', async () => {
    const { shadow } = resources.sun;
    shadow.needsUpdate = false;
    await assembly.addDetail('inside', builderOf(inside));
    expect(shadow.needsUpdate).toBe(true);
  });
});
