import { PerspectiveCamera, Vector3 } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { frameBox } from '@core/scene/frameBox';
import { framingSlopes, lensSlope } from '@core/scene/lens';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import type { CameraView, PartId, VolcanoInputs, WindId } from '../ids';
import {
  CAMERA,
  OPENING,
  UEKAHUNA,
  VENTS,
  assemblyStateOf,
  minutesAt,
  shapeOf,
  sunAt,
  viewDirection,
} from '../model';
import { coarseGround } from './geometry/summitGround';
import { SUMMIT_SMALL } from './geometry/summitSmall';
import { flowMap, placeOfCell } from './geometry/flowMap';
import { Air } from './parts/air';
import { composeVolcano } from './volcanoAssembly';

const SIZE = { width: 960, height: 600, safe: { left: 0, right: 0, top: 0, bottom: 0 } };
const SUNSET_UNIT = 71;
const MARGIN = 1.03;
const EARLY_UNIT = 50;
const FAR_ALONG = [2, 8] as const;

const assembly = runNow(
  composeVolcano(
    {
      materials: new MaterialLibrary(),
      textures: createSceneTextures(),
      software: true,
      small: false,
      stillness: true,
    },
    assemblyStateOf(OPENING, SUNSET_UNIT),
  ),
);

afterAll(() => assembly.dispose());

function stateOf(change: Partial<VolcanoInputs>, unit: number) {
  return assemblyStateOf({ ...OPENING, ...change }, unit);
}

function placeOfPart(part: PartId): Vector3 {
  assembly.root.updateMatrixWorld(true);
  const anchor = assembly.labelAnchors().get(part);
  if (!anchor) throw new Error(`No anchor for ${part}`);
  return anchor.getWorldPosition(new Vector3());
}

function cameraOf(view: CameraView, look: VolcanoInputs['look']): PerspectiveCamera {
  const camera = new PerspectiveCamera(CAMERA.fov, SIZE.width / SIZE.height);
  const { position, target } = frameBox(
    assembly.region(view, shapeOf(SIZE.width, SIZE.height)),
    new Vector3(...viewDirection(view, look)).normalize(),
    framingSlopes(SIZE, lensSlope(CAMERA.fov)),
    MARGIN,
  );
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

function acrossScreen(camera: PerspectiveCamera, place: Vector3): number {
  return place.clone().project(camera).x;
}

function windOn(wind: WindId): { x: number; y: number } {
  const air = new Air(true);
  air.setState(stateOf({ wind }, SUNSET_UNIT));
  return air.uniforms.uWay.value;
}

describe('handedness', () => {
  it('puts the north vent and Uēkahuna towards minus z', () => {
    expect(placeOfPart('northVent').z).toBeLessThan(placeOfPart('southVent').z);
    expect(placeOfPart('uekahuna').z).toBeLessThan(VENTS.north[2]);
    expect(UEKAHUNA[0]).toBeGreaterThan(VENTS.north[0]);
  });

  it('puts the crater floor east of the vents, lower than them', () => {
    expect(placeOfPart('crater').x).toBeGreaterThan(VENTS.north[0]);
    expect(assembly.groundAt(12, -4)).toBeLessThan(assembly.groundAt(0, 0));
    expect(assembly.groundAt(-6, 0)).toBeGreaterThan(assembly.groundAt(12, -4));
  });

  it('carries the cloud with the wind', () => {
    const trade = windOn('trade');
    expect(trade.x).toBeLessThan(0);
    expect(trade.y).toBeGreaterThan(0);
    const other = windOn('southwest');
    expect(other.x).toBeGreaterThan(0);
    expect(other.y).toBeLessThan(0);
  });

  it('sets the Sun in the west, a little south', () => {
    const { direction, elevationDeg } = sunAt(minutesAt(SUNSET_UNIT));
    expect(Math.abs(elevationDeg)).toBeLessThan(4);
    expect(direction[0]).toBeLessThan(-0.9);
    expect(direction[2]).toBeGreaterThan(0);
    expect(direction[2]).toBeLessThan(0.4);
  });

  it('sends the lava to the north-north-east and later to the north-west', () => {
    const { first, turned } = runNow(flowMap(coarseGround(SUMMIT_SMALL).groundAt));
    const middleOf = (channel: Float32Array) => {
      let sum = 0;
      let across = 0;
      channel.forEach((share, cell) => {
        const [x, z] = placeOfCell(cell);
        if (-z < FAR_ALONG[0] || -z > FAR_ALONG[1] || x > 4) return;
        sum += share;
        across += share * x;
      });
      return across / sum;
    };
    expect(middleOf(first)).toBeGreaterThan(VENTS.north[0]);
    expect(middleOf(turned)).toBeLessThan(middleOf(first));
  });

  it('shows the south fountain left, the north one next to it and the tower right', () => {
    assembly.setState(stateOf({ preset: 'height', look: 'whole' }, EARLY_UNIT));
    const camera = cameraOf('fountain', 'whole');
    const south = acrossScreen(camera, placeOfPart('southVent'));
    const north = acrossScreen(camera, placeOfPart('northVent'));
    const tower = acrossScreen(camera, placeOfPart('eiffel'));
    expect(south).toBeLessThan(north);
    expect(north).toBeLessThan(tower);
    const ahead = camera.getWorldDirection(new Vector3());
    const { direction } = sunAt(minutesAt(SUNSET_UNIT));
    expect(ahead.dot(new Vector3(...direction))).toBeGreaterThan(0.6);
  });

  it('shows the south vent in front in the cut look', () => {
    const camera = cameraOf('throat', 'cut');
    const { position } = camera;
    expect(position.distanceTo(placeOfPart('southVent'))).toBeLessThan(
      position.distanceTo(placeOfPart('northVent')),
    );
  });
});
