import { Group, Object3D } from 'three';
import type { PointsMaterial, Vector3 } from 'three';
import type { Steps } from '@core/scene/pacing';
import { smoothstep } from '@core/math';
import type { Scheme } from '@core/theme';
import type { FlightReading, PartId } from '../../../ids';
import type { PartContext } from '../context';
import type { SurfaceKind, WorldPart } from '../types';
import { applyLook, atmosphereUniforms } from './atmosphere';
import { airportLights } from './airport';
import { buildCity, cityMaterials } from './city';
import { Footprints } from './footprints';
import { VDX_SITE, VMR_SITE, isWater } from './geography';
import { groundMesh } from './ground';
import { paintGround } from './groundMap';
import { buildMetro } from './metro';
import { SHAPES, planCity } from './plan';
import { lightInterior } from './props';
import { skyDome } from './sky';
import { buildVdx } from './vdx';
import { buildVmr } from './vmr';

const CITY_SEED = 20261214;
const TIME_OFFSET_S = 500;
const BLUR_RATE = { start: 3, end: 14 } as const;
const GLOW_OPACITY: Readonly<Record<Scheme, number>> = { dark: 1, light: 0.18 };

function onVdxDeck(x: number, z: number): boolean {
  const lx = x - VDX_SITE.x;
  return (
    lx >= VDX_SITE.min[0] && lx <= VDX_SITE.max[0] && z >= VDX_SITE.min[1] && z <= VDX_SITE.max[1]
  );
}

function onVmrDeck(x: number, z: number): boolean {
  return Math.abs(x - VMR_SITE.x) <= VMR_SITE.half && Math.abs(z) <= VMR_SITE.half;
}

export function* buildWorld(context: PartContext): Steps<WorldPart> {
  const group = new Group();
  group.name = 'world';
  const uniforms = atmosphereUniforms();
  applyLook(uniforms, context.scheme);
  group.add(skyDome(context, uniforms));
  const plan = yield* planCity(CITY_SEED);
  const maps = yield* paintGround(plan, context.software);
  context.tracker.track(maps.main);
  context.tracker.track(maps.soft);
  group.add(groundMesh(context, uniforms, maps));
  yield;
  const materials = cityMaterials(context, uniforms);
  group.add(yield* buildCity(context, materials, plan));
  const vdx = yield* buildVdx(context, materials.solid);
  const vmr = yield* buildVmr(context);
  group.add(vdx.group, vmr.group, buildMetro(context));
  const footprints = new Footprints(
    SHAPES.filter((shape) => shape !== 'palm' && shape !== 'spire').flatMap(
      (shape) => plan.shapes[shape],
    ),
  );
  const airport = airportLights(context);
  group.add(...airport);
  const glows = [...vdx.glows, ...vmr.glows, ...airport];
  const setScheme = (scheme: Scheme): void => {
    applyLook(uniforms, scheme);
    glows.forEach((points) => ((points.material as PointsMaterial).opacity = GLOW_OPACITY[scheme]));
    [vdx.glass, vmr.glass].forEach((material) => lightInterior(material, scheme));
    context.invalidate();
  };
  setScheme(context.scheme);
  const vertiport = new Object3D();
  vertiport.name = 'vertiportLabel';
  const anchorAt = (worldX: number): void => {
    const deck = worldX > VMR_SITE.x / 2 ? vmr.deck : vdx.deck;
    if (vertiport.parent !== deck) deck.add(vertiport);
  };
  anchorAt(0);
  const surfaceAt = (x: number, z: number): SurfaceKind => {
    if (onVdxDeck(x, z) || onVmrDeck(x, z)) return 'deck';
    if (isWater(x, z)) return 'water';
    return footprints.heightAt(x, z) > 0 ? 'roof' : 'ground';
  };
  const groundHeightAt = (x: number, z: number): number => {
    if (onVdxDeck(x, z)) return VDX_SITE.deck;
    if (onVmrDeck(x, z)) return VMR_SITE.deck;
    return isWater(x, z) ? 0 : footprints.heightAt(x, z);
  };
  return {
    group,
    labels: new Map<PartId, Object3D>([['vertiport', vertiport]]),
    sun: null,
    vdxDeck: vdx.deck,
    vmrDeck: vmr.deck,
    update(_camera: Vector3, flight: FlightReading): boolean {
      anchorAt(flight.worldX);
      uniforms.uTime.value = flight.clock + TIME_OFFSET_S;
      uniforms.uBlur.value = smoothstep(flight.timeLapse, BLUR_RATE.start, BLUR_RATE.end);
      return false;
    },
    surfaceAt,
    groundHeightAt,
    setScheme,
    dispose: () => group.removeFromParent(),
  };
}
