import type { Group } from 'three';
import { clamp } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, Direction, Point } from '../../ids';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM } from '../../model/scale';
import { cross, dot, normalised, scaled, sum } from '../../model/vectors';
import { FAR } from '../constants';
import { axisPoint, viewDirection } from '../pose';
import type { PartContext, SceneUnit } from './context';

const INSIDE_LIMB = 0.86;
const WIDEST = 1.5;
const ORION_AT = [83, 0, 2.4] as const;

function towards(from: Direction, to: Direction, angle: number): Direction {
  const across = cross(from, to);
  const long = Math.hypot(...across);
  if (long === 0) return from;
  const aside = cross(scaled(across, 1 / long), from);
  return normalised(sum(scaled(from, Math.cos(angle)), scaled(aside, Math.sin(angle))));
}

function limb(body: Direction, look: Direction, kilometres: number, radiusKm: number): Point {
  const wide = Math.min(Math.asin(clamp(radiusKm / kilometres, 0, 1)), WIDEST) * INSIDE_LIMB;
  const apart = Math.acos(clamp(dot(body, look), -1, 1));
  return scaled(towards(body, look, Math.min(wide, apart)), FAR.m);
}

export function buildSkyAnchors({ anchors }: PartContext, root: Group): SceneUnit {
  const [earth, moon, orion] = [0, 1, 2].map(() => anchorAt(root, 0, 0, 0));
  anchors.set('earth', earth).set('moon', moon).set('orion', orion);
  return {
    setState({ sky, map, pose, view }: AssemblyState) {
      if (map) {
        earth.position.set(0, 0, 0);
        moon.position.set(...map.moon);
        orion.position.set(...map.orion);
        return;
      }
      const look = scaled(viewDirection(view, 'wide', pose), -1);
      earth.position.set(...limb(sky.earth, look, sky.radiusKm, EARTH_RADIUS_KM));
      moon.position.set(...limb(sky.moon, look, sky.moonKm, MOON_RADIUS_KM));
      orion.position.set(...axisPoint(pose, ...ORION_AT));
    },
  };
}
