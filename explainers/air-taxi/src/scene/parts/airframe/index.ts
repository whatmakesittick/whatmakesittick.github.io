import { Group, MeshBasicMaterial, Object3D } from 'three';
import type { Material, ShaderMaterial } from 'three';
import { registered, meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import type { Scheme } from '@core/theme';
import type { PartId, Point } from '../../../ids';
import { SCHEME_COLORS } from '../../../theme';
import type { PartContext } from '../context';
import { materialOf } from '../context';
import type { AirframePart } from '../types';
import { cabinGeometry, screenGeometry } from './cabin';
import { cutawayMaterial, setCutawayLook } from './cutaway';
import type { CutawayLook } from './cutaway';
import { gearGeometry } from './gear';
import { buildNavLights } from './lights';
import { SKIN_KIND, glassMaterial, paintMaterial, setSky, skyUniforms } from './livery';
import type { Paints } from './livery';
import { labelPoints } from './anchors';
import { FULL_DETAIL, SOFT_DETAIL, buildSkins } from './skins';

const DARK_PAINT = '#0a0d12';
const LINING = '#8f877b';
const INTERIOR = { vertexColors: true, roughness: 0.8, metalness: 0 } as const;
const GEAR_FINISH = { vertexColors: true, roughness: 0.38, metalness: 0.05 } as const;
const CUTAWAY: Readonly<Record<Scheme, CutawayLook>> = {
  dark: { tint: '#9fc8ec', rim: '#d8f0ff', base: 0.07, glow: 0.55 },
  light: { tint: '#5d86ad', rim: '#2d6fae', base: 0.08, glow: 0.45 },
};

function paintsOf(scheme: Scheme): Paints {
  const colors = SCHEME_COLORS[scheme];
  return {
    paint: colors.paint,
    dark: DARK_PAINT,
    blue: colors.tailBlue,
    lining: LINING,
    glass: colors.glass,
    sky: skyUniforms(colors.skyZenith, colors.skyHorizon),
  };
}

function labelsOf(group: Group): Map<PartId, Object3D> {
  return new Map(
    Object.entries(labelPoints()).map(([id, point]) => {
      const anchor = new Object3D();
      anchor.position.set(...(point as Point));
      group.add(anchor);
      return [id as PartId, anchor];
    }),
  );
}

export function* buildAirframe(context: PartContext): Steps<AirframePart> {
  const group = new Group();
  const paints = paintsOf(context.scheme);
  const skins = yield* buildSkins(context.software ? SOFT_DETAIL : FULL_DETAIL);
  const skin = (geometry: Parameters<typeof meshOf>[1], material: Material) => {
    const mesh = meshOf(context, geometry, material);
    group.add(mesh);
    return mesh;
  };
  const bodyPaint = registered(context, 'cabin', paintMaterial(SKIN_KIND.body, paints));
  const wingPaint = registered(context, 'wing', paintMaterial(SKIN_KIND.wing, paints));
  const tailPaint = registered(context, 'vTail', paintMaterial(SKIN_KIND.tail, paints));
  const cutaway: ShaderMaterial = registered(
    context,
    'cabin',
    cutawayMaterial(CUTAWAY[context.scheme]),
  );
  const body = skin(skins.body, bodyPaint);
  const innerWing = skin(skins.innerWing, wingPaint);
  skins.outerWings.forEach((geometry) => skin(geometry, wingPaint));
  skin(skins.tail, tailPaint);
  const glass = skin(skins.glass, registered(context, 'cabin', glassMaterial(paints)));
  glass.renderOrder = 1;
  yield;
  skin(cabinGeometry(), materialOf(context, 'cabin', INTERIOR));
  yield;
  skin(
    screenGeometry(),
    registered(context, 'cabin', new MeshBasicMaterial({ vertexColors: true })),
  );
  yield;
  skin(gearGeometry({ white: paints.paint }), materialOf(context, 'gear', GEAR_FINISH));
  yield;
  const lights = buildNavLights(context);
  group.add(lights.group);
  yield;
  let cut = false;
  const setCut = (on: boolean) => {
    if (on === cut) return;
    cut = on;
    body.material = on ? cutaway : bodyPaint;
    innerWing.material = on ? cutaway : wingPaint;
    glass.visible = !on;
  };
  return {
    group,
    labels: labelsOf(group),
    update(flight, view) {
      setCut(view.cutaway);
      lights.update(flight);
    },
    setScheme(scheme) {
      setCutawayLook(cutaway, CUTAWAY[scheme]);
      setSky(paints.sky, SCHEME_COLORS[scheme].skyZenith, SCHEME_COLORS[scheme].skyHorizon);
      lights.setScheme(scheme);
    },
    dispose() {
      group.removeFromParent();
    },
  };
}
