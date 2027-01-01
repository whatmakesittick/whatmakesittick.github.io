import { PerspectiveCamera, Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { frameBox } from '@core/scene/frameBox';
import { framingSlopes, lensSlope } from '@core/scene/lens';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import type { VolcanoInputs } from '../ids';
import {
  CAMERA,
  OPENING,
  PIPE_CLOSE_UP,
  assemblyStateOf,
  pipePoint,
  shapeOf,
  viewDirection,
} from '../model';
import type { Assembly } from './assembly';
import { STEADY } from './stages.testkit';
import { composeVolcano } from './volcanoAssembly';

const FRAME = 0.05;
const DISTANCE = 100;
const SETTLED = 200;
const QUIET_UNIT = 15;
const PHONE = { width: 280, height: 236, safe: { left: 0, right: 0, top: 0, bottom: 0 } };
const MARGIN = 1.03;

let assembly: Assembly;

function build(change: Partial<VolcanoInputs>, unit: number, stillness = false): void {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: true,
    small: false,
    stillness,
    film: STEADY,
  };
  assembly = runNow(composeVolcano(resources, assemblyStateOf({ ...OPENING, ...change }, unit)));
}

function show(change: Partial<VolcanoInputs>, unit: number): void {
  assembly.setState(assemblyStateOf({ ...OPENING, ...change }, unit));
}

function isDrawn(name: string): boolean {
  const object: Object3D | undefined = assembly.root.getObjectByName(name);
  if (!object) throw new Error(`Nothing called ${name}`);
  return isShown(object);
}

function phoneX(at: readonly [number, number, number]): number {
  const camera = new PerspectiveCamera(CAMERA.fov, PHONE.width / PHONE.height);
  const { position, target } = frameBox(
    assembly.region('pipe', shapeOf(PHONE.width, PHONE.height)),
    new Vector3(...viewDirection('pipe', 'cut')).normalize(),
    framingSlopes(PHONE, lensSlope(CAMERA.fov)),
    MARGIN,
  );
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return ((new Vector3(...at).project(camera).x + 1) / 2) * PHONE.width;
}

afterEach(() => assembly.dispose());

describe('the scene of the volcano', () => {
  it('rests while the crater is quiet and moves while the fountains play', () => {
    build({}, QUIET_UNIT);
    for (let frame = 0; frame < SETTLED; frame += 1) assembly.update(FRAME, DISTANCE);
    expect(assembly.update(FRAME, DISTANCE)).toBe(false);
    expect(assembly.update(FRAME, DISTANCE, true)).toBe(true);
    show({}, 72);
    expect(assembly.update(FRAME, DISTANCE)).toBe(true);
  });

  it('names the changes in the magma and each fountain only while they last', () => {
    build({}, 72);
    const named = ['firstBubbles', 'fragmentation', 'southFountain', 'northFountain'] as const;
    const shown = () =>
      named.filter((part) => {
        const anchor = assembly.labelAnchors().get(part);
        return anchor !== undefined && isShown(anchor);
      });
    expect(shown()).toEqual(named);
    show({}, QUIET_UNIT);
    expect(shown()).toEqual([]);
  });

  it('points up while the ground rises, down while it sinks and nowhere while it rests', () => {
    build({ look: 'whole' }, QUIET_UNIT);
    const label = () => assembly.labelAnchors().get('groundLift') as Object3D;
    const pointsUp = () => label().parent?.rotation.x === 0;
    expect([isShown(label()), pointsUp()]).toEqual([true, true]);
    show({ look: 'whole' }, 40);
    expect(isShown(label())).toBe(false);
    show({ look: 'whole' }, 72);
    expect([isShown(label()), pointsUp()]).toEqual([true, false]);
    show({}, 72);
    expect(isShown(label())).toBe(false);
  });

  it('names the arrow at the cut in the quiet days and the one across the crater later', () => {
    const arrowX = (unit: number): number => {
      show({ preset: 'forecast' }, unit);
      const label = assembly.labelAnchors().get('groundLift') as Object3D;
      expect(isShown(label)).toBe(true);
      return label.parent?.parent?.position.x ?? 0;
    };
    build({ preset: 'forecast' }, QUIET_UNIT);
    expect(arrowX(QUIET_UNIT)).toBeLessThan(arrowX(90));
  });

  it('stands still for a reader who asked for less motion', () => {
    build({ look: 'whole', view: { ...OPENING.view, cloud: false } }, 72, true);
    assembly.update(FRAME, DISTANCE);
    expect(assembly.update(FRAME, DISTANCE)).toBe(false);
  });

  it('marks the old level on the cut face only, and only with the swelling', () => {
    build({}, 72);
    expect(isDrawn('oldLevel')).toBe(true);
    show({ look: 'whole' }, 72);
    expect(isDrawn('oldLevel')).toBe(false);
    show({ view: { ...OPENING.view, ground: false } }, 72);
    expect(isDrawn('oldLevel')).toBe(false);
  });

  it('puts the ruler beside the ash columns and nowhere else', () => {
    build({}, 72);
    expect(isDrawn('ruler')).toBe(false);
    show({ preset: 'others', volcano: 'helens' }, 72);
    expect(isDrawn('ruler')).toBe(true);
  });

  it('shows the froth beside the pipe, with room for two labels on a phone', () => {
    build({ preset: 'gas', depthM: 600 }, 55, true);
    expect(isDrawn('closeUp')).toBe(true);
    const [x, y, z] = pipePoint(600);
    const { offset, radius } = PIPE_CLOSE_UP;
    const [left, right] = [-radius, radius].map((side) =>
      phoneX([x + offset[0] + side, y + offset[1], z + offset[2]]),
    );
    expect(phoneX([x, y, z])).toBeGreaterThan(PHONE.width * 0.28);
    expect(right - left).toBeGreaterThan(130);
    expect(right).toBeLessThan(PHONE.width);
    show({}, 72);
    expect(isDrawn('closeUp')).toBe(false);
  });

  it('turns the piece over its landing place, or over the edge of the block', () => {
    build({ preset: 'fallout', piece: 90 }, 55);
    expect(isDrawn('strands')).toBe(true);
    expect(isDrawn('lump')).toBe(false);
    show({ preset: 'fallout', piece: 10 }, 55);
    expect(isDrawn('strands')).toBe(false);
    expect(isDrawn('lump')).toBe(true);
  });
});
