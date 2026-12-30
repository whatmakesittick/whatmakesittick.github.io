import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Texture } from 'three';
import { clamp, lerp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import type { LocalLook, SunReading } from '../../ids';
import { EARTH_KM, MOON_RADIUS, beadsAt, diamondOf } from '../../model';
import type { Bead, RimProfile } from '../../model';
import type { WorldResources } from '../worlds';
import {
  CLOSENESS,
  EASE_S,
  EXPOSURE,
  GLARE,
  IRIS,
  OUTLINE,
  PLANE_SIZE,
  RIM_LIGHT,
  SLIVER,
  SOLAR_NORTH,
} from './constants';
import { FLAME_SHAPES } from './flames';
import { MOST_GLINTS, brightestOf, canGlint, glintsOf, lightOf, placeGlints } from './glints';
import { PICTURE_VERTEX, pictureFragment } from './shaders/picture';

export interface SunMaps {
  readonly corona: Texture;
  readonly faces: Texture;
  readonly flames: Texture;
}

function rimTexture({ heights }: RimProfile): DataTexture {
  const halves = Uint16Array.from(heights, (height) => DataUtils.toHalfFloat(height));
  const texture = new DataTexture(halves, heights.length, 1, RedFormat, HalfFloatType);
  texture.wrapS = RepeatWrapping;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function uniformsOf(maps: SunMaps, rim: Texture) {
  return {
    uRim: { value: rim },
    uFaces: { value: maps.faces },
    uCorona: { value: maps.corona },
    uFlames: { value: maps.flames },
    uShapes: { value: FLAME_SHAPES },
    uMoon: { value: new Vector3() },
    uTurns: { value: new Vector2() },
    uGlints: { value: Array.from({ length: MOST_GLINTS }, () => new Vector4()) },
    uStar: { value: new Vector4() },
    uGain: { value: 0 },
    uSky: { value: 0 },
    uFace: { value: 0 },
    uDepth: { value: 0 },
    uWhite: { value: 0 },
    uFilter: { value: 0 },
    uOutline: { value: 0 },
    uReach: { value: 1 },
    uTime: { value: 0 },
  };
}

function approach(from: number, to: number, step: number): number {
  return from + clamp(to - from, -step, step);
}

function shareOf(value: number, { from, to }: { readonly from: number; readonly to: number }) {
  return clamp((value - from) / (to - from), 0, 1);
}

function sliverOf({ kind, covered }: LocalLook): number {
  return kind === 'total' ? 0 : shareOf(covered, SLIVER);
}

export class SunPicture {
  readonly mesh: Mesh;
  brightest: Bead | null = null;
  private readonly tracker = new ResourceTracker();
  private readonly rim: RimProfile;
  private readonly small: boolean;
  private readonly jumps: boolean;
  private readonly shimmers: boolean;
  private readonly uniforms: ReturnType<typeof uniformsOf>;
  private light = 0;
  private wanted: { readonly filter: number; readonly exposure: number };
  private shown: { filter: number; exposure: number };

  constructor(resources: WorldResources, maps: SunMaps, rim: RimProfile, first: SunReading) {
    const { materials, small, stillness, software } = resources;
    this.rim = rim;
    this.small = small;
    this.jumps = stillness;
    this.shimmers = !stillness && !software;
    this.wanted = { filter: Number(first.filter), exposure: first.exposure };
    this.shown = { ...this.wanted };
    this.uniforms = uniformsOf(maps, this.tracker.track(rimTexture(rim)));
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: PICTURE_VERTEX,
      fragmentShader: pictureFragment(software),
      toneMapped: false,
      depthWrite: false,
    });
    materials.register(UNDIMMED_GROUP, this.tracker.track(material));
    const plane = this.tracker.track(new PlaneGeometry(PLANE_SIZE, PLANE_SIZE));
    this.mesh = new Mesh(plane, material);
    this.setState(first);
  }

  setState(reading: SunReading): void {
    const { look, zenithAngle, filter, exposure, outline } = reading;
    const { uMoon, uTurns, uOutline } = this.uniforms;
    uMoon.value.set(look.offset[0], look.offset[1], look.ratio / (MOON_RADIUS * EARTH_KM));
    uTurns.value.set(zenithAngle - SOLAR_NORTH, zenithAngle);
    uOutline.value = outline ? OUTLINE : 0;
    const sliver = filter && outline ? sliverOf(look) : 0;
    const shines = (!filter || sliver > 0) && canGlint(look);
    const beads = shines ? beadsAt(this.rim, look, zenithAngle) : [];
    this.shine(beads, sliver > 0 ? SLIVER.glow * sliver : outline ? GLARE.clean : 1);
    this.wanted = { filter: Number(filter), exposure };
    if (this.jumps) this.shown = { ...this.wanted };
    this.develop();
  }

  seenFrom(cameraDistance: number): void {
    const { distance, power, least, most } = CLOSENESS;
    this.uniforms.uReach.value = clamp((cameraDistance / distance) ** power, least, most);
  }

  update(deltaSeconds: number): boolean {
    const { wanted, shown } = this;
    const eases = wanted.filter !== shown.filter || wanted.exposure !== shown.exposure;
    if (eases) {
      shown.filter = approach(shown.filter, wanted.filter, deltaSeconds / EASE_S.filter);
      shown.exposure = approach(shown.exposure, wanted.exposure, deltaSeconds / EASE_S.exposure);
      this.develop();
    }
    const flickers = this.shimmers && this.light > 0 && shown.filter < 1;
    if (flickers) this.uniforms.uTime.value += deltaSeconds;
    return eases || flickers;
  }

  dispose(): void {
    this.tracker.dispose();
  }

  private shine(beads: readonly Bead[], strength: number): void {
    const { uGlints, uStar } = this.uniforms;
    this.light = lightOf(beads);
    this.brightest = brightestOf(beads);
    const power = GLARE.power * strength * (this.light / GLARE.light) ** GLARE.growth;
    placeGlints(uGlints.value, glintsOf(beads), power);
    const diamond = diamondOf(beads);
    const [right, up] = diamond?.at ?? [0, 0];
    uStar.value.set(right, up, diamond ? GLARE.star * strength : 0, GLARE.starReach);
  }

  private develop(): void {
    const { filter, exposure } = this.shown;
    const { uGain, uFilter, uSky, uFace, uWhite, uDepth } = this.uniforms;
    const stops = exposure - EXPOSURE.middle;
    const iris = 1 + (this.light / IRIS.light) ** IRIS.power;
    uFilter.value = filter;
    const latitude = EXPOSURE.latitude[stops < 0 ? 'shorter' : 'longer'];
    uGain.value = (EXPOSURE.corona * 2 ** (stops * latitude)) / iris;
    uSky.value = 2 ** (stops * EXPOSURE.skyLatitude) / iris;
    uFace.value = shareOf(exposure, EXPOSURE.earthshine) / iris;
    uWhite.value = shareOf(exposure, EXPOSURE.whitens);
    const thin = clamp(exposure - RIM_LIGHT.thickerBelow + 1, 0, 1);
    uDepth.value = RIM_LIGHT.depth * (this.small ? lerp(RIM_LIGHT.thicker, 1, thin) : 1);
  }
}
