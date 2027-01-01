import { PerspectiveCamera, Scene, ShaderMaterial, Vector3 } from 'three';
import type { BufferGeometry, Mesh, Object3D, Points, Vector2 } from 'three';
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
import { DESKTOP, EVERY_STAGE, LAPTOP, PHONE_PAGE } from '@core/scene/stages.testkit';
import type { SpaceMaps, SpaceWorld, WorldResources } from '../worlds';
import { composeSpace } from '.';
import { earthsBetween } from './parts/row';
import { ARRIVING } from './shaders/row';

const FRAME_S = 0.05;
const SLIDE_UNITS = 0.05;
const HOP = 0.02;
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

function cameraOf(inputs: Inputs, unit: number, size: ViewportSize): PerspectiveCamera {
  const { position, target, zoom, near, far } = poseOf(assemblyStateOf(inputs, unit), areaOf(size));
  const camera = new PerspectiveCamera();
  applyLens(camera, size, lensSlope(FIELD_DEG));
  Object.assign(camera, { zoom, near, far });
  camera.updateProjectionMatrix();
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

function face({ root }: SpaceWorld, camera: PerspectiveCamera, height: number): void {
  const { onBeforeRender, geometry, material } = root.getObjectByName('stars') as Points;
  const getSize = (size: Vector2) => size.set(0, height);
  const renderer = { getPixelRatio: () => 1, getSize } as never;
  root.updateMatrixWorld(true);
  onBeforeRender(renderer, new Scene(), camera, geometry, material as never, null as never);
}

function expectRoomForLabel(point: Vector3, camera: PerspectiveCamera, size: ViewportSize): void {
  const { width, height, safe } = size;
  const at = point.project(camera);
  const [x, y] = [((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height];
  expect(x).toBeGreaterThan(safe.left + LABEL_ROOM_PX.side);
  expect(x).toBeLessThan(width - safe.right - LABEL_ROOM_PX.side);
  expect(y).toBeGreaterThan(safe.top + LABEL_ROOM_PX.top);
  expect(y).toBeLessThan(height - safe.bottom - LABEL_ROOM_PX.side);
}

function rowOf({ root }: SpaceWorld) {
  const { visible, geometry, material } = root.getObjectByName('row') as Mesh<
    BufferGeometry,
    ShaderMaterial
  >;
  const earths = geometry.drawRange.count / 6;
  const counted = Math.max(0, material.uniforms.uCounted.value - ARRIVING + 1);
  return { visible, earths, counted };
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
      world.update(2, 5);
      expect(world.update(FRAME_S, 5)).toBe(false);
    },
  );

  it('lays Earths side by side up to the Moon once it is at its true distance', () => {
    const { world, show } = open({ stillness: false });
    expect(rowOf(world).visible).toBe(false);
    show({ ...OPENING, distance: 'true' }, 26);
    world.update(SHRINK_S * 0.9, 5);
    expect(rowOf(world).visible).toBe(false);
    world.update(SHRINK_S * 0.2, 5);
    expect(rowOf(world).visible).toBe(true);
    const counts = Array.from({ length: 4 }, () => {
      world.update(0.4, 5);
      return rowOf(world).counted;
    });
    expect(counts).toEqual(counts.toSorted((a, b) => a - b));
    expect(rowOf(world)).toMatchObject({ earths: 27, counted: 27 });
    expect(world.update(FRAME_S, 5)).toBe(false);
    show(OPENING, 26);
    world.update(1, 5);
    expect(rowOf(world).visible).toBe(false);
  });

  it('simply has the row of Earths for a reader who wants no motion', () => {
    const { world, show } = open();
    show({ ...OPENING, distance: 'true' }, 26);
    expect(rowOf(world)).toEqual({ visible: true, earths: 27, counted: 27 });
    show(OPENING, 26);
    expect(rowOf(world).visible).toBe(false);
  });

  it('counts the Earths that fit between the two surfaces', () => {
    const { moon } = read({ ...OPENING, distance: 'true' }, 50)[0];
    const between = moon.distance - 1 - MOON_RADIUS;
    expect(between / 2).toBeCloseTo(27.4, 1);
    expect(earthsBetween(moon.distance)).toBe(27);
    expect(moon.distance / 2).toBeCloseTo(28, 1);
  });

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
      expectRoomForLabel(placeOf(world, part), cameraOf(inputs, 50, size), size);
    });
  });

  it.each(EVERY_STAGE)('leaves room for the labels at the true distance on %s', (_name, size) => {
    const inputs: Inputs = { ...OPENING, distance: 'true' };
    const { world, show } = open({}, inputs);
    [0, 26, 50, 100].forEach((unit) => {
      show(inputs, unit);
      const camera = cameraOf(inputs, unit, size);
      face(world, camera, size.height);
      (['earth', 'moon', 'umbra'] as const).forEach((part) =>
        expectRoomForLabel(placeOf(world, part), camera, size),
      );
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

  it.each([
    ['aug2', 14, 83],
    ['last', 24, 60],
  ] as const)('slides the name of the path of %s along without a hop', (event, from, to) => {
    const { world, show } = open({}, { ...TRACK, event }, from);
    const part = event === 'last' ? 'trackLast' : 'trackNow';
    const places = Array.from({ length: Math.round((to - from) / SLIDE_UNITS) }, (_, step) => {
      show({ ...TRACK, event }, from + step * SLIDE_UNITS);
      return [placeOf(world, part), placeOf(world, 'spot')];
    });
    const paces = places.slice(1).map((now, at) => {
      const [name, spot] = now.map((place, which) => place.distanceTo(places[at][which]));
      return name / spot;
    });
    const hops = paces.slice(1).map((pace, at) => Math.abs(pace - paces[at]));
    expect(Math.max(...hops)).toBeLessThan(HOP);
  });

  it('takes the name of the path away while it changes to the other side of the spot', () => {
    const { world, show } = open({ stillness: false }, TRACK, 80);
    world.update(1, 5);
    expect(shown(world, 'trackNow')).toBe(true);
    const ahead = placeOf(world, 'trackNow');
    show(TRACK, 84);
    expect(world.update(FRAME_S, 5)).toBe(true);
    expect(shown(world, 'trackNow')).toBe(false);
    expect(placeOf(world, 'trackNow').distanceTo(ahead)).toBeGreaterThan(0.5);
    world.update(1, 5);
    expect(shown(world, 'trackNow')).toBe(true);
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
      pixel: 0.002,
      small: true,
    });
    const camera = new PerspectiveCamera();
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld();
    face(world, camera, 900);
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
