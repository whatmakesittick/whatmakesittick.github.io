import { PerspectiveCamera, Scene, ShaderMaterial, Vector3 } from 'three';
import type { BufferGeometry, Mesh, Object3D, Points } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { earthData } from '@core/earth/earth.data';
import { applyLens, lensSlope } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import { MONTH_IDS, PART_IDS } from '../../ids';
import type { Inputs, PartId, SpaceReading, SpaceView } from '../../ids';
import { MOON_RADIUS, OPENING, SHRINK_S, assemblyStateOf } from '../../model';
import { FIELD_DEG, areaOf, poseOf } from '../framing';
import { DESKTOP, LAPTOP, PHONE_PAGE } from '../stages.testkit';
import type { SpaceMaps, SpaceWorld, WorldResources } from '../worlds';
import { composeSpace } from '.';

const FRAME_S = 0.05;
const LABEL_ROOM_PX = { top: 44, side: 20 } as const;
const PARTS = PART_IDS.slice(0, PART_IDS.indexOf('moonAugust') + 1);
const MONTHS: Inputs = { ...OPENING, preset: 'months' };
const TRACK: Inputs = { ...OPENING, preset: 'track', view: { ...OPENING.view, track: true } };

function read(inputs: Inputs, unit: number): readonly [SpaceReading, SpaceView] {
  const { space, view } = assemblyStateOf(inputs, unit);
  if (!space) throw new Error('no reading for space');
  return [space, view as SpaceView];
}

let worlds: SpaceWorld[] = [];

function open(own: Partial<WorldResources> = {}, inputs = OPENING, unit = 26) {
  const materials = new MaterialLibrary();
  const renderer = { render: vi.fn(), getRenderTarget: () => null, setRenderTarget: vi.fn() };
  const resources: WorldResources = {
    renderer,
    materials,
    textures: createSceneTextures(),
    software: true,
    small: false,
    stillness: true,
    ...own,
  };
  const [reading, view] = read(inputs, unit);
  const world = runNow(composeSpace(resources, reading, view, earthData));
  new Scene().add(world.root);
  worlds.push(world);
  return {
    world,
    materials,
    renderer,
    show: (next: Inputs, at: number) => world.setState(...read(next, at)),
  };
}

function snapshot({ root }: SpaceWorld): string {
  const values: unknown[] = [];
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    values.push(object.name, object.visible, object.matrixWorld.elements.map(rounded));
    const { material, geometry } = object as Mesh;
    if (material instanceof ShaderMaterial) {
      Object.entries(material.uniforms).forEach(([name, { value }]) => {
        const plain = typeof value === 'number' ? rounded(value) : value?.toArray?.().map(rounded);
        values.push(name, plain);
      });
    }
    const power = geometry?.getAttribute?.('aPower');
    if (power) values.push([...power.array]);
  });
  return JSON.stringify(values);
}

function rounded(value: number): number {
  return Math.round(value * 1e9) / 1e9 + 0;
}

function placeOf(world: SpaceWorld, part: PartId): Vector3 {
  world.root.updateMatrixWorld(true);
  return (world.labelAnchors().get(part) as Object3D).getWorldPosition(new Vector3());
}

function shown(world: SpaceWorld, part: PartId): boolean {
  return isShown(world.labelAnchors().get(part) as Object3D);
}

function onStage(point: Vector3, inputs: Inputs, size: ViewportSize) {
  const { position, target, zoom, near, far } = poseOf(assemblyStateOf(inputs, 50), areaOf(size));
  const camera = new PerspectiveCamera();
  applyLens(camera, size, lensSlope(FIELD_DEG));
  Object.assign(camera, { zoom, near, far });
  camera.updateProjectionMatrix();
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const { x, y } = point.project(camera);
  return { x: ((x + 1) / 2) * size.width, y: ((1 - y) / 2) * size.height };
}

function cloudDrift({ root }: SpaceWorld): number {
  const earth = root.getObjectByName('earth') as Mesh<BufferGeometry, ShaderMaterial>;
  return earth.material.uniforms.uDrift.value;
}

function picture() {
  return { width: 2, height: 1, close: vi.fn() } as unknown as ImageBitmap;
}

const MAPS: SpaceMaps = {
  earth: { whole: picture(), track: picture(), clouds: picture() },
  trackBox: [-25, 6, 63, 50],
  moon: { color: picture(), relief: picture() },
  moonHeights: { lowestKm: -9, highestKm: 10.75 },
};

afterEach(() => {
  worlds.forEach((world) => world.dispose());
  worlds = [];
});

describe('the space world', () => {
  it('has an anchor for each of its parts', () => {
    const { world } = open();
    expect([...world.labelAnchors().keys()].toSorted()).toEqual([...PARTS].toSorted());
  });

  it('shows the same picture whichever way the clock came', () => {
    const { world, show } = open();
    [OPENING, TRACK, MONTHS, { ...OPENING, probeKm: 1000 }].forEach((inputs) => {
      show(inputs, 40);
      const there = snapshot(world);
      [80, 5, 95].forEach((unit) => show(inputs, unit));
      show(inputs, 40);
      expect(snapshot(world)).toBe(there);
    });
  });

  it.each([OPENING, { ...OPENING, distance: 'true' }, MONTHS, TRACK] satisfies Inputs[])(
    'draws nothing more once a paused picture has settled',
    (inputs) => {
      const { world } = open({ stillness: false, software: false }, inputs);
      world.update(1, 5);
      expect(world.update(FRAME_S, 5)).toBe(false);
    },
  );

  it('lets the wind carry the clouds with the clock', () => {
    const { world, show } = open();
    const drifts = [10, 50, 90].map((unit) => {
      show(OPENING, unit);
      return cloudDrift(world);
    });
    expect(drifts).toEqual(drifts.toSorted((a, b) => b - a));
    expect(new Set(drifts).size).toBe(3);
  });

  it.each([
    ['orbit', PHONE_PAGE],
    ['orbit', LAPTOP],
    ['orbit', DESKTOP],
    ['sunLine', LAPTOP],
    ['sunLine', DESKTOP],
  ] as const)('keeps the label %s on the stage in every month', (part, size) => {
    const { world, show } = open({}, MONTHS, 50);
    MONTH_IDS.forEach((event) => {
      const inputs = { ...MONTHS, event };
      show(inputs, 50);
      expect(shown(world, part)).toBe(true);
      const { x, y } = onStage(placeOf(world, part), inputs, size);
      expect(x).toBeGreaterThan(size.safe.left + LABEL_ROOM_PX.side);
      expect(x).toBeLessThan(size.width - size.safe.right - LABEL_ROOM_PX.side);
      expect(y).toBeGreaterThan(size.safe.top + LABEL_ROOM_PX.top);
      expect(y).toBeLessThan(size.height - size.safe.bottom - LABEL_ROOM_PX.side);
    });
  });

  it('puts the spot on the Strait and hides its label when the shadow misses', () => {
    const { world, show } = open();
    const spot = placeOf(world, 'spot');
    expect(spot.length()).toBeCloseTo(1, 1);
    expect(spot.x).toBeLessThan(0);
    show(OPENING, 5);
    expect(shown(world, 'spot')).toBe(false);
  });

  it('moves the Moon out to its true distance and back', () => {
    const { world, show } = open({ stillness: false });
    const near = placeOf(world, 'moon').z;
    show({ ...OPENING, distance: 'true' }, 26);
    expect(placeOf(world, 'moon').z).toBeCloseTo(near);
    expect(world.update(SHRINK_S / 2, 5)).toBe(true);
    const halfway = placeOf(world, 'moon').z;
    world.update(SHRINK_S, 5);
    const far = placeOf(world, 'moon').z;
    expect(halfway).toBeGreaterThan(near);
    expect(far).toBeGreaterThan(halfway);
    expect(far).toBeGreaterThan(55);
    expect(world.update(FRAME_S, 5)).toBe(false);
  });

  it('glides from one new Moon to the next', () => {
    const { world, show } = open({ stillness: false }, { ...MONTHS, event: 'may6' }, 50);
    const may = placeOf(world, 'moon').y;
    show({ ...MONTHS, event: 'oct29' }, 50);
    expect(placeOf(world, 'moon').y).toBeCloseTo(may);
    expect(world.update(0.175, 5)).toBe(true);
    expect(Math.abs(placeOf(world, 'moon').y)).toBeLessThan(2);
    world.update(1, 5);
    const october = placeOf(world, 'moon').y;
    expect(may).toBeGreaterThan(4.5);
    expect(october).toBeLessThan(-4.5);
  });

  it('puts the names of the two cones where the shadow is seen', () => {
    const { world, show } = open();
    [OPENING, { ...MONTHS, event: 'may6' } as Inputs].forEach((inputs) => {
      show(inputs, 5);
      const moon = placeOf(world, 'moon');
      const axis = (world.root.getObjectByName('moon') as Mesh).getWorldPosition(new Vector3());
      const [dark, pale] = [placeOf(world, 'umbra'), placeOf(world, 'penumbra')];
      const away = ({ x, y }: Vector3) => Math.hypot(x - axis.x, y - axis.y);
      expect(away(dark)).toBeLessThan(MOON_RADIUS / 2);
      expect(away(pale)).toBeGreaterThan(away(dark));
      expect(dark.z).toBeLessThan(moon.z);
      expect(pale.z).toBeLessThan(dark.z);
    });
  });

  it('gives the golden ghost of the chosen month up for the Moon', () => {
    const { world, show } = open({}, MONTHS, 50);
    expect(shown(world, 'moonAugust')).toBe(false);
    expect(shown(world, 'moonFebruary')).toBe(true);
    show({ ...MONTHS, event: 'may6' }, 50);
    expect(shown(world, 'moonAugust')).toBe(true);
  });

  it('fades the chosen pin and the tracks in', () => {
    const { world, show } = open({ stillness: false });
    expect(shown(world, 'pinKyiv')).toBe(false);
    show({ ...TRACK, pinned: true, place: 'kyiv' }, 40);
    expect(shown(world, 'trackNow')).toBe(false);
    world.update(FRAME_S, 5);
    expect(shown(world, 'pinKyiv')).toBe(true);
    expect(shown(world, 'trackNow')).toBe(true);
    world.update(1, 5);
    expect(world.update(FRAME_S, 5)).toBe(false);
  });

  it('draws no pins until one is asked for', () => {
    const { world, show } = open();
    const pins = () => world.root.getObjectsByProperty('name', 'pins').filter(isShown);
    expect(pins()).toHaveLength(0);
    show({ ...OPENING, probeKm: 1000 }, 26);
    expect(pins()).toHaveLength(1);
    show(OPENING, 26);
    expect(pins()).toHaveLength(0);
  });

  it('keeps the labels on the limbs and the cones clear of the Earth', () => {
    const { world } = open();
    const pose = poseOf(assemblyStateOf(OPENING, 26), {
      slopes: { horizontal: 0.4, vertical: 0.3 },
      small: true,
    });
    const camera = new PerspectiveCamera();
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld();
    world.root.updateMatrixWorld(true);
    const stars = world.root.getObjectByName('stars') as Points;
    const renderer = { getPixelRatio: () => 1 };
    stars.onBeforeRender(
      renderer as never,
      new Scene(),
      camera,
      stars.geometry,
      stars.material as never,
      null as never,
    );
    const moon = (world.root.getObjectByName('moon') as Mesh).position;
    const [earthLabel, moonLabel] = [placeOf(world, 'earth'), placeOf(world, 'moon')];
    expect(earthLabel.length()).toBeCloseTo(1);
    expect(moonLabel.distanceTo(moon)).toBeCloseTo(MOON_RADIUS);
    const across = (point: Vector3) => point.clone().project(camera).x;
    expect(across(moonLabel)).toBeLessThan(across(moon));
    expect(across(earthLabel)).toBeGreaterThan(across(new Vector3()));
    (['umbra', 'penumbra'] as const).forEach((part) => {
      const sight = placeOf(world, part).sub(camera.position).normalize();
      expect(camera.position.clone().cross(sight).length()).toBeGreaterThan(1);
    });
  });

  it('puts the maps on and keeps them', () => {
    const { world } = open({ stillness: false });
    const { uniforms } = (world.root.getObjectByName('earth') as Mesh).material as ShaderMaterial;
    const drawnClouds = uniforms.uWeather.value;
    runNow(world.dress(MAPS));
    expect(uniforms.uWhole.value.image).toBe(MAPS.earth.whole);
    expect(uniforms.uDressed.value).toBe(0);
    expect(world.update(0.25, 5)).toBe(true);
    expect(uniforms.uDressed.value).toBeCloseTo(0.5);
    world.update(1, 5);
    expect(uniforms.uDressed.value).toBe(1);
    expect(uniforms.uWholeWas.value).toBe(uniforms.uWhole.value);
    expect(uniforms.uWeather.value).not.toBe(drawnClouds);
    expect(uniforms.uWeatherWas.value).toBe(uniforms.uWeather.value);
  });

  it('paints the weather once and hands every map over before the first frame', () => {
    const { world, renderer } = open({ software: false });
    const [strips, painted, real, realStrips] = [4, 4, 6, 16];
    expect(renderer.render).toHaveBeenCalledTimes(strips + painted);
    runNow(world.dress(MAPS));
    expect(renderer.render).toHaveBeenCalledTimes(strips + painted + real + realStrips);
    expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null);
  });

  it('frees everything it made', () => {
    const { world } = open();
    const freed = vi.fn();
    const made = new Set<unknown>();
    world.root.traverse((object) => {
      const { geometry, material } = object as Mesh;
      [geometry, material].flat().forEach((resource) => {
        if (!resource || made.has(resource)) return;
        made.add(resource);
        resource.addEventListener('dispose', freed);
      });
    });
    world.dispose();
    expect(freed.mock.calls.length).toBe(made.size);
    expect(world.root.parent).toBeNull();
  });
});
