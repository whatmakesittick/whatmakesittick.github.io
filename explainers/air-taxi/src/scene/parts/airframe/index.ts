import { Group, MeshBasicMaterial, Object3D } from 'three';
import type { Material, ShaderMaterial } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { Scheme } from '@core/theme';
import type { PartId, Point } from '../../../ids';
import { BATTERY_PACKS, GROUND_Y, V_TAIL, wingChordY } from '../../../model/layout';
import { SCHEME_COLORS } from '../../../theme';
import type { PartContext } from '../context';
import { materialOf, meshOf, owned } from '../context';
import type { AirframePart } from '../types';
import { cabinGeometry, screenGeometry } from './cabin';
import { cutawayMaterial, setCutawayLook } from './cutaway';
import type { CutawayLook } from './cutaway';
import { gearGeometry } from './gear';
import { buildNavLights } from './lights';
import { SKIN_KIND, glassMaterial, paintMaterial } from './livery';
import type { Paints } from './livery';
import { FULL_DETAIL, SOFT_DETAIL, buildSkins } from './skins';

const DARK_PAINT = '#0a0d12';
const LINING = '#8f877b';
const INTERIOR = { vertexColors: true, roughness: 0.8, metalness: 0 } as const;
const GEAR_FINISH = { vertexColors: true, roughness: 0.38, metalness: 0.05 } as const;
const CUTAWAY: Readonly<Record<Scheme, CutawayLook>> = {
  dark: { tint: '#9fc8ec', rim: '#d8f0ff', base: 0.07, glow: 0.55 },
  light: { tint: '#5d86ad', rim: '#2d6fae', base: 0.08, glow: 0.45 },
};
const LABEL_POINTS: Readonly<Partial<Record<PartId, Point>>> = {
  cabin: [1.3, 0.25, -0.66],
  wing: [0.7, wingChordY(3.8), -3.8],
  vTail: [-2.6, V_TAIL.rootY + 1.1, -1.6],
  gear: [-0.55, GROUND_Y + 0.2, -1.05],
  battery: BATTERY_PACKS[0].to,
};

function paintsOf(scheme: Scheme): Paints {
  const colors = SCHEME_COLORS[scheme];
  return {
    paint: colors.paint,
    dark: DARK_PAINT,
    blue: colors.tailBlue,
    lining: LINING,
    glass: colors.glass,
  };
}

function labelsOf(group: Group): Map<PartId, Object3D> {
  return new Map(
    Object.entries(LABEL_POINTS).map(([id, point]) => {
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
  const bodyPaint = owned(context, 'cabin', paintMaterial(SKIN_KIND.body, paints.paint, paints));
  const wingPaint = owned(context, 'wing', paintMaterial(SKIN_KIND.wing, paints.paint, paints));
  const tailPaint = owned(context, 'vTail', paintMaterial(SKIN_KIND.tail, paints.blue, paints));
  const cutaway: ShaderMaterial = owned(context, 'cabin', cutawayMaterial(CUTAWAY[context.scheme]));
  const body = skin(skins.body, bodyPaint);
  const innerWing = skin(skins.innerWing, wingPaint);
  skins.outerWings.forEach((geometry) => skin(geometry, wingPaint));
  skin(skins.tail, tailPaint);
  const glass = skin(skins.glass, owned(context, 'cabin', glassMaterial(paints)));
  glass.renderOrder = 1;
  yield;
  skin(cabinGeometry(), materialOf(context, 'cabin', INTERIOR));
  yield;
  skin(screenGeometry(), owned(context, 'cabin', new MeshBasicMaterial({ vertexColors: true })));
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
      lights.setScheme(scheme);
    },
    dispose() {
      group.removeFromParent();
    },
  };
}
