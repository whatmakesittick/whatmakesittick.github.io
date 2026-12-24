import {
  BackSide,
  DataTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
} from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { noiseTile } from '../geometry/noise';
import type { Octaves } from '../geometry/noise';
import type { PartContext } from './context';
import { EARTH_FRAGMENT, EARTH_VERTEX } from './earthShader';

export interface EarthPart {
  readonly group: Group;
}

const DOME = { width: 24, height: 12, order: 1000 } as const;
const FIELD_SIZE = { software: 256, full: 512 } as const;
const FIELD_ANISOTROPY = 8;
const CONTRAST = 1.55;
const BYTE = 255;

const BILLOWS: Octaves = { seed: 301, periodU: 4, octaves: 6, gain: 0.55 };
const STREAKS: Octaves = { seed: 331, periodU: 3, periodV: 14, octaves: 4, gain: 0.6 };
const CELLS: Octaves = { seed: 361, periodU: 9, octaves: 3, ridged: true };
const PLATES: Octaves = { seed: 391, periodU: 3, octaves: 6, gain: 0.52 };

const CHANNELS = 4;
const TEXELS_PER_STEP = 65_536;

function* fieldTexture(software: boolean): Steps<DataTexture> {
  const size = software ? FIELD_SIZE.software : FIELD_SIZE.full;
  const data = new Uint8ClampedArray(size * size * CHANNELS);
  for (const [channel, noise] of [BILLOWS, STREAKS, CELLS, PLATES].entries()) {
    const { values } = yield* noiseTile(size, noise);
    for (let at = 0; at < values.length; at += 1) {
      data[at * CHANNELS + channel] = (0.5 + 0.5 * CONTRAST * values[at]) * BYTE;
      if (at % TEXELS_PER_STEP === TEXELS_PER_STEP - 1) yield;
    }
  }
  const texture = new DataTexture(new Uint8Array(data.buffer), size, size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = software ? LinearFilter : LinearMipmapLinearFilter;
  texture.generateMipmaps = !software;
  texture.anisotropy = software ? 1 : FIELD_ANISOTROPY;
  texture.needsUpdate = true;
  return texture;
}

export function* buildEarth(context: PartContext): Steps<EarthPart> {
  const { uSun, uTime, uInfrared } = context.space;
  const field = context.tracker.track(yield* fieldTexture(context.software));
  const material = registered(
    context,
    UNDIMMED_GROUP,
    new ShaderMaterial({
      uniforms: {
        uField: { value: field },
        uSun,
        uTime,
        uInfrared,
      },
      vertexShader: EARTH_VERTEX,
      fragmentShader: EARTH_FRAGMENT,
      side: BackSide,
      depthWrite: false,
      defines: context.software ? { SOFT: '' } : {},
    }),
  );
  const dome = new Mesh(
    context.tracker.track(new SphereGeometry(1, DOME.width, DOME.height)),
    material,
  );
  dome.name = 'earth';
  dome.frustumCulled = false;
  dome.renderOrder = DOME.order;
  const group = new Group();
  group.add(dome);
  return { group };
}
