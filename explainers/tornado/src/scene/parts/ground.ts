import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  DoubleSide,
  DataTexture,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  Texture,
  Vector3,
} from 'three';
import type { Camera, IUniform, PerspectiveCamera, WebGLRenderer, Mesh } from 'three';
import { toRadians } from '@core/math';
import { seededRandom } from '@core/random';
import { yieldToMain } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { landGeometry } from '../geometry/land';
import type { Pictures } from '../geometry/pictures';
import type { PatchColours } from '../geometry/prairie';
import {
  DEBRIS_VERTEX,
  GRASS_FRAGMENT,
  GRASS_VERTEX,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
} from '../shaders/groundShader';
import type { LandAt } from '../../ids';
import { shaded } from '../things/thing';
import type { Shading } from '../things/thing';
import type { Quality } from './clouds';

export interface Paint {
  readonly colours: PatchColours;
  readonly pictures: Pictures;
}

export interface Ground {
  readonly root: Group;
  readonly land: BufferGeometry;
  paint(paint: Paint, renderer: WebGLRenderer): Promise<void>;
  update(deltaSeconds: number): boolean;
  dispose(): void;
}

interface Lawn {
  readonly room: number;
  readonly tufts: number;
  readonly blades: number;
  readonly tall: number;
  readonly wide: number;
  readonly fade: number;
  readonly pieces: number;
}

const LAND_GRID = {
  software: [120, 192],
  small: [150, 256],
  full: [190, 330],
} as const satisfies Record<Quality, readonly [rings: number, sectors: number]>;
const LAWNS: Readonly<Record<Quality, readonly Lawn[]>> = {
  software: [{ room: 40, tufts: 2200, blades: 7, tall: 0.5, wide: 0.022, fade: 0, pieces: 1 }],
  small: [
    { room: 22, tufts: 3000, blades: 12, tall: 0.34, wide: 0.008, fade: 0, pieces: 2 },
    { room: 90, tufts: 5200, blades: 12, tall: 0.36, wide: 0.026, fade: 8, pieces: 1 },
  ],
  full: [
    { room: 24, tufts: 4200, blades: 14, tall: 0.34, wide: 0.0065, fade: 0, pieces: 2 },
    { room: 110, tufts: 8600, blades: 12, tall: 0.36, wide: 0.02, fade: 8, pieces: 1 },
  ],
};
const SHARPNESS = 8;
const TUFT_SCALE = 0.35;
const LAWN_SEED = 31;

function tuft({ blades, wide, pieces }: Lawn, random: () => number): BufferGeometry {
  const places: number[] = [];
  const faces: number[] = [];
  for (let blade = 0; blade < blades; blade += 1) {
    const turn = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * 3.4;
    const [x, z] = [Math.cos(turn) * out, Math.sin(turn) * out];
    const facing = random() * Math.PI * 2;
    const [across, deep] = [Math.cos(facing), Math.sin(facing)];
    const high = 0.55 + 0.45 * random();
    const lean = (random() - 0.5) * 0.5;
    const first = places.length / 3;
    for (let piece = 0; piece < pieces; piece += 1) {
      const up = piece / pieces;
      const half = (wide * (1 - up * 0.45)) / TUFT_SCALE;
      const drift = lean * up * up;
      [-1, 1].forEach((side) =>
        places.push(
          x + across * half * side - deep * drift,
          up * high,
          z + deep * half * side + across * drift,
        ),
      );
    }
    places.push(x - deep * lean, high, z + across * lean);
    for (let piece = 1; piece < pieces; piece += 1) {
      const low = first + (piece - 1) * 2;
      faces.push(low, low + 1, low + 2, low + 2, low + 1, low + 3);
    }
    const tip = first + pieces * 2;
    faces.push(tip - 2, tip - 1, tip);
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
    .setIndex(faces);
}

function lawnGeometry(lawn: Lawn, seed: number): InstancedBufferGeometry {
  const random = seededRandom(seed);
  const geometry = new InstancedBufferGeometry();
  const base = tuft(lawn, random);
  geometry.setAttribute('position', base.getAttribute('position'));
  geometry.setIndex(base.getIndex());
  const spots = Float32Array.from({ length: lawn.tufts * 4 }, () => random());
  geometry.setAttribute('aPlace', new InstancedBufferAttribute(spots, 4));
  geometry.instanceCount = lawn.tufts;
  return geometry;
}

const DEBRIS: Readonly<Record<Quality, number>> = { software: 120, small: 260, full: 420 };
const DEBRIS_SEED = 47;

function debrisGeometry(count: number): InstancedBufferGeometry {
  const random = seededRandom(DEBRIS_SEED);
  const box = new BoxGeometry(1, 1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', box.getAttribute('position'));
  geometry.setAttribute('normal', box.getAttribute('normal'));
  geometry.setIndex(box.getIndex());
  const flights = Float32Array.from({ length: count * 4 }, () => random());
  const kinds = new Float32Array(count * 4);
  for (let piece = 0; piece < count; piece += 1) {
    const size = 0.35 + 2.3 * random() ** 4;
    kinds.set([size, size * (0.12 + 0.5 * random()), random(), random()], piece * 4);
  }
  geometry.setAttribute('aFlight', new InstancedBufferAttribute(flights, 4));
  geometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 4));
  geometry.instanceCount = count;
  return geometry;
}

const TONES = { uNearTone: 'near', uAroundTone: 'around', uOutsideTone: 'outside' } as const;
type ToneUniforms = Readonly<Record<keyof typeof TONES | 'uTurf', IUniform<Texture>>>;

function blank(): Texture {
  const texture = new DataTexture(new Uint8Array(4), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

function hung(image: ImageBitmap, quality: Quality, tiled: boolean): Texture {
  const texture = new Texture(image);
  texture.flipY = false;
  texture.wrapS = tiled ? RepeatWrapping : ClampToEdgeWrapping;
  texture.wrapT = texture.wrapS;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = quality === 'software' ? 1 : SHARPNESS;
  texture.needsUpdate = true;
  return texture;
}

const GRASS_SEEN_M = 120;
const LEVEL = 0.02;
const PAINT_S = 0.9;

export function looksDown(camera: PerspectiveCamera): boolean {
  const { y } = camera.getWorldDirection(new Vector3());
  const below = (Math.sqrt(1 - y * y) * Math.tan(toRadians(camera.fov) / 2)) / camera.zoom;
  return y - below < LEVEL;
}

export function buildGround(
  quality: Quality,
  shared: Record<string, IUniform>,
  landAt: LandAt,
  stillness: boolean,
): Ground {
  const tracker = new ResourceTracker();
  const root = new Group();
  root.name = 'ground';
  const uPainted = { value: 0 };
  const plain = tracker.track(blank());
  const tones: ToneUniforms = {
    uNearTone: { value: plain },
    uAroundTone: { value: plain },
    uOutsideTone: { value: plain },
    uTurf: { value: plain },
  };
  let isPainted = false;
  let isGone = false;
  const add = (
    name: string,
    geometry: BufferGeometry,
    shading: Shading,
    uniforms: Record<string, IUniform> = {},
  ): Mesh => {
    const mesh = shaded(tracker, name, geometry, shading, {
      ...shared,
      ...tones,
      uPainted,
      ...uniforms,
    });
    root.add(mesh);
    return mesh;
  };
  const isGrassSeen = (camera: Camera) => {
    const { x, y, z } = camera.position;
    return y - landAt(x, z) < GRASS_SEEN_M && looksDown(camera as PerspectiveCamera);
  };
  const land = add('land', landGeometry(LAND_GRID[quality]), {
    vertexShader: GROUND_VERTEX,
    fragmentShader: GROUND_FRAGMENT,
  });
  const lawns = LAWNS[quality].map((lawn, index) => {
    const geometry = lawnGeometry(lawn, LAWN_SEED + index);
    const mesh = add(
      `grass${index}`,
      geometry,
      { vertexShader: GRASS_VERTEX, fragmentShader: GRASS_FRAGMENT, side: DoubleSide },
      {
        uRoom: { value: lawn.room },
        uTall: { value: lawn.tall },
        uFade: { value: lawn.fade },
      },
    );
    mesh.visible = false;
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      geometry.instanceCount = isGrassSeen(camera) ? lawn.tufts : 0;
    };
    return mesh;
  });
  const debris = debrisGeometry(DEBRIS[quality]);
  add('debris', debris, {
    vertexShader: DEBRIS_VERTEX,
    fragmentShader: GRASS_FRAGMENT,
  }).onBeforeRender = (_renderer, _scene, camera) => {
    debris.instanceCount = looksDown(camera as PerspectiveCamera) ? DEBRIS[quality] : 0;
  };
  const hang = async (
    uniform: IUniform<Texture>,
    image: ImageBitmap,
    renderer: WebGLRenderer,
    tiled = false,
  ) => {
    if (isGone) {
      image.close();
      return;
    }
    tracker.track({ dispose: () => image.close() });
    const texture = tracker.track(hung(image, quality, tiled));
    renderer.initTexture(texture);
    uniform.value = texture;
    await yieldToMain();
  };
  return {
    root,
    land: land.geometry,
    async paint({ colours, pictures }, renderer) {
      await hang(tones.uNearTone, colours[TONES.uNearTone], renderer);
      await hang(tones.uAroundTone, colours[TONES.uAroundTone], renderer);
      await hang(tones.uOutsideTone, colours[TONES.uOutsideTone], renderer);
      await hang(tones.uTurf, pictures.turf, renderer, true);
      if (isGone) return;
      isPainted = true;
      lawns.forEach((lawn) => {
        lawn.visible = true;
      });
    },
    update(deltaSeconds) {
      if (!isPainted || uPainted.value >= 1) return false;
      uPainted.value = stillness ? 1 : Math.min(1, uPainted.value + deltaSeconds / PAINT_S);
      return true;
    },
    dispose() {
      isGone = true;
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
