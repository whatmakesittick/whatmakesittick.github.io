import { BoxGeometry, DirectionalLight, Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { partContext } from '../testing';
import { createSunlight } from './sunlight';
import type { Sunlight } from './sunlight';

describe('the shadows of the station', () => {
  const light = new DirectionalLight();
  const camera = new PerspectiveCamera(32, 1);
  let sunlight: Sunlight;

  const isRedrawnAfter = (change: () => void): boolean => {
    light.shadow.needsUpdate = false;
    change();
    return light.shadow.needsUpdate;
  };
  const lookFrom = (distance: number): void => {
    camera.position.set(0, 0, distance);
    camera.lookAt(0, 0, 0);
    sunlight.follow(camera);
  };

  beforeEach(() => {
    const station = new Group();
    const truss = new Mesh(new BoxGeometry(200, 4, 4));
    truss.castShadow = true;
    station.add(truss);
    sunlight = createSunlight({ ...partContext(), software: false }, light, station);
    sunlight.aim(new Vector3(0, 1, 0.2).normalize());
    lookFrom(20);
  });

  it('are drawn only when something asks for them', () => {
    expect(light.shadow.autoUpdate).toBe(false);
    expect(isRedrawnAfter(() => lookFrom(20))).toBe(false);
    expect(isRedrawnAfter(() => lookFrom(19.5))).toBe(false);
  });

  it('are drawn again when the Sun moves and when the camera sees more', () => {
    expect(isRedrawnAfter(() => sunlight.aim(new Vector3(0, 1, 0.3).normalize()))).toBe(true);
    lookFrom(20);
    expect(isRedrawnAfter(() => lookFrom(60))).toBe(true);
  });
});
