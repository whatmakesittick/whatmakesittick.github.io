import { DirectionalLight, Group } from 'three';
import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightAim } from '@core/scene/lighting';
import { THEME } from '../theme';

export const LIGHT_RIG: Readonly<Record<LightName, LightAim>> & { distance: number } = {
  distance: 12,
  key: { color: THEME.keyLight, intensity: 3.1, direction: [-0.32, 0.86, 0.4] },
  fill: { color: THEME.fillLight, intensity: 0.4, direction: [0.85, 0.32, 0.25] },
  rim: { color: '#fff6ea', intensity: 1.9, direction: [-0.16, 0.55, -0.82] },
};

const CLOSE_LIGHT_NAMES = ['rake', 'rim'] as const;

type CloseLightName = (typeof CLOSE_LIGHT_NAMES)[number];

export const CLOSE_LIGHT_RIG: Readonly<Record<CloseLightName, LightAim>> = {
  rake: { color: '#ffe0b8', intensity: 2.4, direction: [-0.55, 0.8, -0.4] },
  rim: { color: '#fff3e2', intensity: 2, direction: [0.7, 0.55, -0.55] },
};

export class CloseLights {
  readonly root = new Group();
  private readonly lights: readonly [DirectionalLight, LightAim][];

  constructor() {
    this.root.name = 'closeLights';
    this.lights = CLOSE_LIGHT_NAMES.map((name) => {
      const spec = CLOSE_LIGHT_RIG[name];
      const light = new DirectionalLight(spec.color, 0);
      light.position.set(...spec.direction).setLength(LIGHT_RIG.distance);
      this.root.add(light);
      return [light, spec];
    });
  }

  set(amount: number): void {
    this.lights.forEach(([light, spec]) => (light.intensity = spec.intensity * amount));
  }
}

export function pianoLight(lighting: Pick<Lighting, LightName>): () => void {
  return aimLights(lighting, LIGHT_RIG, LIGHT_RIG.distance);
}
