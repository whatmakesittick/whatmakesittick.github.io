import { ACESFilmicToneMapping, NoToneMapping, Object3D, Scene } from 'three';
import type { WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { LIGHT_NAMES } from '@core/scene/lighting';
import type { LightName, Lighting } from '@core/scene/lighting';
import { leaveLightToTheWorlds } from './coreLook';

describe('the light of core', () => {
  it('is off while the worlds bring their own, and on again afterwards', () => {
    const lights = Object.fromEntries(LIGHT_NAMES.map((name) => [name, new Object3D()]));
    const lighting = lights as unknown as Pick<Lighting, LightName>;
    const scene = new Scene();
    scene.environmentIntensity = 0.6;
    const renderer = { toneMapping: ACESFilmicToneMapping, shadowMap: { enabled: false } };
    const restore = leaveLightToTheWorlds(lighting, scene, renderer as unknown as WebGLRenderer);
    expect(Object.values(lights).some(({ visible }) => visible)).toBe(false);
    expect(scene.environmentIntensity).toBe(0);
    expect(renderer).toEqual({ toneMapping: NoToneMapping, shadowMap: { enabled: true } });
    restore();
    expect(Object.values(lights).every(({ visible }) => visible)).toBe(true);
    expect(scene.environmentIntensity).toBe(0.6);
    expect(renderer).toEqual({ toneMapping: ACESFilmicToneMapping, shadowMap: { enabled: false } });
  });
});
