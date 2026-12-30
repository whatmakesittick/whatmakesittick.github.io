import { Mesh, Scene } from 'three';
import type { IUniform, ShaderMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FULL_TURN } from '@core/math';
import { MaterialLibrary, UNDIMMED_GROUP } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import type { Inputs, PartId, SunReading, SunView } from '../../ids';
import { OPENING, angleOf, assemblyStateOf } from '../../model';
import { loadRim } from '../worlds';
import type { WorldResources } from '../worlds';
import { composeSun } from '.';

const PARTS: readonly PartId[] = [
  'corona',
  'streamer',
  'prominence',
  'pinkRim',
  'diamond',
  'bead',
  'moonDisc',
  'sunDisc',
];
const CORONA: Inputs = { ...OPENING, sight: 'sun', preset: 'corona' };
const FRAME_S = 0.05;
const CROWN_DISTANCE = 11.5;
const rim = await loadRim();

function read(unit: number, inputs: Partial<Inputs> = {}): [SunReading, SunView] {
  const { sun, view } = assemblyStateOf({ ...CORONA, ...inputs }, unit);
  if (!sun) throw new Error('no reading of the Sun');
  return [sun, view as SunView];
}

function open(unit: number, options: Partial<WorldResources> = {}) {
  const renderer = { render: vi.fn(), getRenderTarget: () => null, setRenderTarget: vi.fn() };
  const resources: WorldResources = {
    renderer,
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: false,
    small: false,
    stillness: true,
    ...options,
  };
  const world = runNow(composeSun(resources, ...read(unit), rim));
  const picture = world.root.children.find((child) => child instanceof Mesh) as Mesh;
  const material = picture.material as ShaderMaterial;
  const uniforms: Record<string, IUniform> = material.uniforms;
  const look = () => {
    const values = Object.entries(uniforms).filter(([, { value }]) => !isTexture(value));
    const anchors = [...world.labelAnchors()].map(([part, anchor]) => [
      part,
      isShown(anchor),
      anchor.position.toArray(),
    ]);
    return JSON.stringify([values, anchors]);
  };
  return { world, material, uniforms, look, resources, renderer };
}

function isTexture(value: unknown): boolean {
  return typeof value === 'object' && value !== null && 'isTexture' in value;
}

describe('the Sun through a telescope', () => {
  it('has an anchor for each of its parts', () => {
    const { world } = open(50);
    expect([...world.labelAnchors().keys()].toSorted()).toEqual(PARTS.toSorted());
  });

  it('shows a moment the same way whether it comes from before or after', () => {
    const { world, look } = open(5);
    [5, 28.5, 37, 39.5, 41, 50, 59.5, 80].forEach((unit) => {
      world.setState(...read(0));
      world.setState(...read(unit));
      const forwards = look();
      world.setState(...read(100, { exposure: 9 }));
      world.setState(...read(unit));
      expect(look(), `${unit}`).toBe(forwards);
    });
  });

  it('marks beads only while there are some and the pink rim only while it is free', () => {
    const { world } = open(50);
    const shown = (part: PartId) => isShown(world.labelAnchors().get(part)!);
    const at = (unit: number) => {
      world.setState(...read(unit));
      return [shown('bead'), shown('pinkRim')];
    };
    expect(at(10)).toEqual([false, false]);
    expect(at(37)).toEqual([true, true]);
    expect(at(43)).toEqual([false, true]);
    expect(at(50)).toEqual([false, false]);
    expect(at(57)).toEqual([false, true]);
  });

  it('points at pink beside the glare, and at a prominence that the Moon does not cover', () => {
    const { world } = open(50);
    const angle = (part: PartId) => {
      const { x, y } = world.labelAnchors().get(part)!.position;
      return angleOf([x, y]);
    };
    [36, 38, 39.5, 58, 59.5, 62].forEach((unit) => {
      world.setState(...read(unit));
      expect(Math.abs(angle('pinkRim') - angle('bead')) % FULL_TURN, `${unit}`).toBeGreaterThan(
        0.13,
      );
    });
    const height = (unit: number) => {
      const [reading, view] = read(unit);
      world.setState(reading, view);
      const { x, y } = world.labelAnchors().get('prominence')!.position;
      return (
        Math.hypot(x - reading.look.offset[0], y - reading.look.offset[1]) - reading.look.ratio
      );
    };
    [30, 41, 45, 50, 55, 59.5, 70].forEach((unit) =>
      expect(height(unit), `${unit}`).toBeGreaterThan(0.02),
    );
  });

  it('lets the thin piece beside a moved Moon glow, but no wide one and no total one', () => {
    const { world, uniforms } = open(50, { stillness: false });
    const glow = (moonKm: number | null, unit = 50) => {
      world.setState(...read(unit, { preset: 'discs', place: 'luxor', moonKm }));
      return uniforms.uGlints.value[0].z;
    };
    expect(glow(382_000)).toBeGreaterThan(0);
    expect(glow(385_000)).toBeGreaterThan(0);
    expect([glow(382_000, 10), glow(403_000), glow(357_000)]).toEqual([0, 0, 0]);
    glow(382_000);
    for (let step = 0; step < 10; step += 1) world.update(FRAME_S, CROWN_DISTANCE);
    expect(world.update(FRAME_S, CROWN_DISTANCE)).toBe(false);
  });

  it('stays still in the dark and shimmers only while beads shine', () => {
    const { world } = open(50, { stillness: false });
    expect(world.update(FRAME_S, CROWN_DISTANCE)).toBe(false);
    world.setState(...read(37));
    expect(world.update(FRAME_S, CROWN_DISTANCE)).toBe(true);
    const slow = open(37, { stillness: false, software: true });
    expect(slow.world.update(FRAME_S, CROWN_DISTANCE)).toBe(false);
  });

  it('eases the filter and the exposure, and jumps with reduced motion', () => {
    const { world, uniforms } = open(50, { stillness: false });
    const { uFilter } = uniforms;
    const glasses = { view: { ...OPENING.view, glasses: true } };
    world.setState(...read(50, glasses));
    expect(uFilter.value).toBe(0);
    expect(world.update(FRAME_S, CROWN_DISTANCE)).toBe(true);
    expect(uFilter.value).toBeGreaterThan(0);
    for (let step = 0; step < 10; step += 1) world.update(FRAME_S, CROWN_DISTANCE);
    expect(uFilter.value).toBe(1);
    expect(world.update(FRAME_S, CROWN_DISTANCE)).toBe(false);
    const still = open(50);
    still.world.setState(...read(50, glasses));
    expect(still.uniforms.uFilter.value).toBe(1);
  });

  it('gives its picture to the group that never dims and lets go of everything', () => {
    const { world, material, resources, renderer } = open(50);
    expect(resources.materials.groupOf(material)).toBe(UNDIMMED_GROUP);
    expect(renderer.render).toHaveBeenCalled();
    new Scene().add(world.root);
    const freed = vi.fn();
    material.addEventListener('dispose', freed);
    world.dispose();
    expect(freed).toHaveBeenCalledOnce();
    expect(world.root.parent).toBeNull();
  });
});
