import { MeshBasicMaterial, PlaneGeometry } from 'three';
import type { BufferGeometry, Texture } from 'three';
import type { ResourceTracker } from '@core/scene/resources';
import { applyCut } from '../cut';
import { registered } from '../context';
import type { PartContext } from '../context';
import { paintedTexture } from '../room/canvasTexture';
import type { Painter } from '../room/canvasTexture';

export interface ShadowSpot {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly width: number;
  readonly depth: number;
}

const TEXTURE_PX = 128;
const INSET = 0.24;
const BLUR = 0.09;
const CORNER = 0.18;
const LIFT_M = 0.0006;
const textures = new WeakMap<ResourceTracker, Texture>();

const paintShadow: Painter = (context, size) => {
  const inset = size * INSET;
  context.filter = `blur(${size * BLUR}px)`;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.roundRect(inset, inset, size - 2 * inset, size - 2 * inset, size * CORNER);
  context.fill();
};

function shadowTexture(context: PartContext): Texture {
  let texture = textures.get(context.tracker);
  if (!texture) {
    texture = context.tracker.track(paintedTexture(TEXTURE_PX, paintShadow, [1, 1]));
    textures.set(context.tracker, texture);
  }
  return texture;
}

export function shadowMaterial(
  context: PartContext,
  group: string,
  opacity: number,
): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    color: 0x000000,
    alphaMap: shadowTexture(context),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return applyCut(registered(context, group, material), 'clip');
}

export function shadowGeometry(spot: ShadowSpot): BufferGeometry {
  const spread = 1 / (1 - 2 * INSET);
  return new PlaneGeometry(spot.width * spread, spot.depth * spread)
    .rotateX(-Math.PI / 2)
    .translate(spot.x, spot.y + LIFT_M, spot.z);
}
