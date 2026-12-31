import { Vector2, Vector3, Vector4 } from 'three';
import type { Mesh, Texture } from 'three';
import type { Aurora } from '../../aurora';
import { drawn, geometryOf, level, shaded } from '../../field/context';
import type { NightEarthImages } from '../../geometry/nightEarthData';
import { LAYERS } from '../constants';
import type { OrbitContext } from '../context';
import { GLOBE_FRAGMENT, GLOBE_VERTEX } from '../shaders/globe';
import { COVERING, pictureOf } from './upload';

const WHOLE_TURN_DEG = 360;
const GRAZING = { software: '.5', full: '.8' } as const;

export interface GlobePictures {
  readonly land: Texture;
  readonly lights: Texture;
  readonly nearLights: Texture;
}

export function globePictures(
  { tracker, software }: OrbitContext,
  { land, lights, nearLights }: NightEarthImages,
): GlobePictures {
  const of = (image: ImageBitmap, isColor = false) =>
    tracker.track(pictureOf(image, software, isColor));
  return { land: of(land, true), lights: of(lights), nearLights: of(nearLights) };
}

export interface Globe {
  readonly mesh: Mesh;
  readonly uSun: { readonly value: Vector3 };
  readonly uShown: { value: number };
  readonly uPure: { value: number };
  readonly uFilm: { readonly value: Vector4 };
  readonly uPictureSize: { readonly value: Vector2 };
}

export function buildGlobe(
  context: OrbitContext,
  aurora: Aurora,
  pictures: GlobePictures,
  images: NightEarthImages,
): Globe {
  const { nearBox } = images;
  const [west, , east] = nearBox;
  const uSun = { value: new Vector3(1, 0, 0) };
  const uShown = level(1);
  const uPure = level(0);
  const uFilm = { value: new Vector4() };
  const uPictureSize = { value: new Vector2(1, 1) };
  const material = shaded(
    context,
    {
      uSun,
      uShown,
      uPure,
      uPictureSize,
      uFilm,
      uGlow: { value: aurora.glow },
      uLand: { value: pictures.land },
      uLights: { value: pictures.lights },
      uNearLights: { value: pictures.nearLights },
      uNearBox: { value: new Vector4(...nearBox) },
      uTexels: {
        value: new Vector3(
          Math.log2(images.land.width),
          Math.log2(images.lights.width),
          Math.log2((images.nearLights.width * WHOLE_TURN_DEG) / (east - west)),
        ),
      },
    },
    {
      vertexShader: GLOBE_VERTEX,
      fragmentShader: GLOBE_FRAGMENT,
      defines: context.software
        ? { PLAIN: '', GRAZING: GRAZING.software }
        : { GRAZING: GRAZING.full },
      depthTest: false,
      depthWrite: false,
    },
  );
  const cover = geometryOf({ position: [3, COVERING] }, [0, 1, 2]);
  return {
    mesh: drawn(context, cover, material, 'globe', LAYERS.globe),
    uSun,
    uShown,
    uPure,
    uFilm,
    uPictureSize,
  };
}
