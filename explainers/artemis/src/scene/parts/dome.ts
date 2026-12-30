import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three';
import type { Group } from 'three';
import { readCities, readCoast } from '@core/earth/earthData';
import type { EarthData } from '@core/earth/earthData';
import { MASK_PLANS, biomeMap, landMask } from '@core/earth/landMasks';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import type { AssemblyState, Direction, SkyReading } from '../../ids';
import { PAD_FOCUS } from '../../model/scale';
import { cross, scaled, sum } from '../../model/vectors';
import { LAYERS } from '../constants';
import type { MoonData } from '../geometry/moonData';
import { readMoon } from '../geometry/moonData';
import type { MoonImages } from '../geometry/moonData';
import { noiseVolume } from '../geometry/noiseVolume';
import { DOME_FRAGMENT, DOME_VERTEX } from '../shaders/domeShader';
import { LAUNCH_SHORES, LAUNCH_WINDOW } from '../shaders/earth';
import { level, shaded, unpicked, vector } from './context';
import type { PartContext, SceneUnit, Uniforms } from './context';

const COVERING_TRIANGLE = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
const AXES = 3;
const STEPS_OF_AIR = { full: 14, software: 8 } as const;
const LAUNCH_SKY_KM = 9;
const CITY_MAP = { width: 2048, height: 1024, small: 1.1, large: 4.2 } as const;

function* cityMap(data: string): Steps<Texture> {
  const canvas = document.createElement('canvas');
  canvas.width = CITY_MAP.width;
  canvas.height = CITY_MAP.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context) {
    context.fillStyle = '#000';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = 'lighter';
    const cities = readCities(data);
    for (const [index, { at, size }] of cities.entries()) {
      const x = ((at[0] + 180) / 360) * canvas.width;
      const y = ((90 - at[1]) / 180) * canvas.height;
      const radius = CITY_MAP.small + size * CITY_MAP.large;
      const glow = context.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, `rgba(255,255,255,${0.35 + 0.65 * size})`);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = glow;
      context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
      if (index % 400 === 0) yield;
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  return texture;
}

export interface MoonPictures {
  fetch(): void;
  isComing(): boolean;
}

export interface SkyMaps {
  readonly uniforms: Uniforms;
  readonly moon: MoonPictures;
}

function pictureOf(image: ImageBitmap, isColour: boolean): Texture {
  const texture = new Texture(image);
  texture.colorSpace = isColour ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

export function* skyMaps(
  { tracker, software, air }: PartContext,
  earth: EarthData,
  moon: MoonData,
): Steps<SkyMaps> {
  air.uniforms.uNoise.value = tracker.track(yield* noiseVolume(software));
  yield;
  const rings = readCoast(earth.coast);
  yield;
  const world = tracker.track(yield* landMask(rings, MASK_PLANS.world, software));
  yield;
  const launch = { window: LAUNCH_WINDOW, shoreWidths: LAUNCH_SHORES };
  const launchMap = tracker.track(yield* landMask(rings, launch, software));
  yield;
  const biomes = tracker.track(biomeMap());
  yield;
  const cities = tracker.track(yield* cityMap(earth.cities));
  const uMoonColour = { value: tracker.track(new Texture()) as Texture };
  const uMoonRelief = { value: tracker.track(new Texture()) as Texture };
  const uMoonReady = level(0);
  let gone = false;
  let asked = false;
  let arrived = false;
  let shown = false;
  tracker.track({
    dispose() {
      gone = true;
    },
  });
  const show = ({ color, relief }: MoonImages) => {
    if (gone) {
      color.close();
      relief.close();
      return;
    }
    uMoonColour.value = tracker.track(pictureOf(color, true));
    uMoonRelief.value = tracker.track(pictureOf(relief, false));
    uMoonReady.value = 1;
  };
  return {
    moon: {
      isComing() {
        const coming = asked && !shown;
        shown = arrived;
        return coming;
      },
      fetch() {
        if (asked) return;
        asked = true;
        void readMoon(moon)
          .then(show, () => undefined)
          .finally(() => {
            arrived = true;
          });
      },
    },
    uniforms: {
      uWorld: { value: world },
      uLaunchMap: { value: launchMap },
      uBiomes: { value: biomes },
      uCities: { value: cities },
      uMoonColour,
      uMoonRelief,
      uMoonReady,
      uReliefKm: level(moon.highestKm - moon.lowestKm),
    },
  };
}

type Globe = Pick<SkyReading, 'earthPole' | 'earthPrime'>;

function onMap({ sky, place }: AssemblyState): Globe {
  const reach = Math.hypot(place.moonX, place.moonY);
  const [cos, sin] = [place.moonX / reach, place.moonY / reach];
  const turned = (way: Direction): Direction => {
    const [x, y, north] = sum(...sky.axes.map((axis, at) => scaled(axis, way[at])));
    return [x * cos + y * sin, north, x * sin - y * cos];
  };
  return { earthPole: turned(sky.earthPole), earthPrime: turned(sky.earthPrime) };
}

export function globeTurn(matrix: Matrix3, { earthPole, earthPrime }: Globe): Matrix3 {
  const east = cross(earthPole, earthPrime);
  return matrix.set(...earthPrime, ...east, ...earthPole);
}

export interface Dome extends SceneUnit {
  readonly group: Group;
}

function isLaunch({ map, pose, place }: AssemblyState): boolean {
  return map === null && pose.focus === PAD_FOCUS && place.heightKm < LAUNCH_SKY_KM;
}

export function buildDome(context: PartContext, maps: SkyMaps): Dome {
  const { air, tracker, software } = context;
  const uToGlobe = { value: new Matrix3() };
  const uMoonFace = vector();
  const uMoonNorth = vector();
  const uUnproject = { value: new Matrix4() };
  const uCameraWorld = { value: new Matrix4() };
  const uniforms = {
    ...maps.uniforms,
    uToGlobe,
    uMoon: air.moon.way,
    uMoonFace,
    uMoonNorth,
    uMoonKm: air.moon.km,
    uUnproject,
    uCameraWorld,
    uGlare: air.glare,
    uSpace: air.space,
  };
  const steps = { AIR_STEPS: software ? STEPS_OF_AIR.software : STEPS_OF_AIR.full };
  const geometry = tracker.track(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(COVERING_TRIANGLE, AXES));
  const group = namedGroup('dome');
  const [whole, launch] = [steps, { ...steps, LAUNCH_SKY: 1 }].map((defines) => {
    const shaders = { vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT };
    const look = { ...shaders, depthWrite: false, defines };
    const mesh = unpicked(new Mesh(geometry, shaded(context, UNDIMMED_GROUP, uniforms, look)));
    mesh.renderOrder = LAYERS.dome;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      air.measure(renderer, scene, camera);
      uUnproject.value.copy(camera.projectionMatrixInverse);
      uCameraWorld.value.copy(camera.matrixWorld);
    };
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    setState(state) {
      const { sky } = state;
      launch.visible = isLaunch(state);
      whole.visible = !launch.visible;
      globeTurn(uToGlobe.value, state.map ? onMap(state) : sky);
      if (state.map) {
        uMoonFace.value.set(-1, 0, 0);
        uMoonNorth.value.set(0, 1, 0);
        return;
      }
      uMoonFace.value.set(...sky.moonFace);
      uMoonNorth.value.set(...sky.north);
    },
  };
}
