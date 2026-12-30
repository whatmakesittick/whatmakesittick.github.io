import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  SRGBColorSpace,
} from 'three';
import { clamp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { STANDPOINT } from '../../../model';
import { SKY_BODY_IDS } from '../../../ids';
import type { GroundReading, SkyBodyId } from '../../../ids';
import { azel } from '../../stage';
import { DOME_M, LAMP } from '../constants';
import type { Point } from '../geometry/solids';
import { LIGHTS_FRAGMENT, LIGHTS_VERTEX } from '../shaders/lights';
import { BOATS, boatPlace } from './boats';
import { shaded } from './context';
import type { GroundContext } from './context';
import { LANTERN_AT } from './lighthouse';

const AXES = 3;
const LOOK_CHANNELS = 4;
const [WITH_LAMP, WITH_FLASH] = [-1, -2];
const LANTERN = { tone: '#fff0cc', size: 150, small: 90 } as const;
const STAR_TONES: Readonly<Partial<Record<SkyBodyId, string>>> = {
  venus: '#fffbea',
  jupiter: '#fff1d8',
  mercury: '#ffe9d2',
  saturn: '#ffe8c0',
  aldebaran: '#ffc890',
  betelgeuse: '#ffbd86',
  capella: '#fff0cf',
  pollux: '#ffe2ba',
};
const SMALL_LAMP = 0.62;
const PLAIN_STAR = '#dfe9ff';
const SIZE = { faintest: 2.4, perMagnitude: 1.05, zero: 2 } as const;

const DIMMER = { perMagnitude: 0.19, least: 0.4 } as const;

function shineOf(magnitude: number): number {
  return clamp(0.8 - magnitude * DIMMER.perMagnitude, DIMMER.least, 1);
}

export function sizeOf(magnitude: number): number {
  return SIZE.faintest + Math.max(SIZE.zero - magnitude, 0) * SIZE.perMagnitude;
}

export function flashAt(seconds: number): number {
  const since = seconds % LAMP.periodS;
  const shares = LAMP.flashes.map((start) => {
    const off = (since - start - LAMP.flashS) / LAMP.flashS;
    return clamp(1 - off * off, 0, 1);
  });
  return Math.max(...shares);
}

export interface SkyLights {
  readonly points: Points;
  setBodies(bodies: GroundReading['bodies']): void;
}

export function buildLights(context: GroundContext): SkyLights {
  const lamps: (readonly [at: Point, tone: string, size: number, shown: number])[] = [
    [LANTERN_AT, LANTERN.tone, context.small ? LANTERN.small : LANTERN.size, WITH_FLASH],
    ...BOATS.flatMap((boat) => {
      const [x, y, z] = boatPlace(boat);
      const [cos, sin] = [Math.cos(boat.turn), Math.sin(boat.turn)];
      return boat.lights.map(([[a, b, c], tone, size]) => {
        const at: Point = [x + a * cos + c * sin, y + b, z - a * sin + c * cos];
        return [at, tone, size, WITH_LAMP] as const;
      });
    }),
  ];
  const bodies = SKY_BODY_IDS.length;
  const count = bodies + lamps.length;
  const places = new BufferAttribute(new Float32Array(count * AXES), AXES);
  const looks = new BufferAttribute(new Float32Array(count * LOOK_CHANNELS), LOOK_CHANNELS);
  const shown = new BufferAttribute(new Float32Array(count), 1);
  const setLook = (index: number, tone: string, size: number) => {
    const { r, g, b } = new Color(tone).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
    looks.setXYZW(index, r, g, b, size);
  };
  lamps.forEach(([at, tone, size, how], lamp) => {
    places.setXYZ(bodies + lamp, ...at);
    setLook(bodies + lamp, tone, how === WITH_LAMP && context.small ? size * SMALL_LAMP : size);
    shown.setX(bodies + lamp, how);
  });
  const geometry = context.tracker.track(new BufferGeometry());
  geometry.setAttribute('position', places);
  geometry.setAttribute('aLook', looks);
  geometry.setAttribute('aShown', shown);
  const material = shaded(context, UNDIMMED_GROUP, {
    vertexShader: LIGHTS_VERTEX,
    fragmentShader: LIGHTS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    premultipliedAlpha: true,
  });
  const points = new Points(geometry, material);
  points.name = 'lights';
  points.frustumCulled = false;
  points.raycast = () => undefined;
  points.onBeforeRender = (renderer) => {
    context.uniforms.uDots.value = renderer.getPixelRatio();
  };
  return {
    points,
    setBodies(all) {
      all.forEach(({ id, azimuthDeg, altitudeDeg, magnitude, shown: share }) => {
        const index = SKY_BODY_IDS.indexOf(id);
        const { x, y, z } = azel(azimuthDeg, altitudeDeg).multiplyScalar(DOME_M);
        places.setXYZ(index, x, y + STANDPOINT.eyeM, z);
        setLook(index, STAR_TONES[id] ?? PLAIN_STAR, sizeOf(magnitude));
        shown.setX(index, share * shineOf(magnitude));
      });
      [places, looks, shown].forEach((attribute) => {
        attribute.needsUpdate = true;
      });
    },
  };
}
