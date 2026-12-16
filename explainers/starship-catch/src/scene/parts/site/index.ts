import { Color, HemisphereLight } from 'three';
import type { Object3D, Texture } from 'three';
import { activeScheme } from '@core/theme';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, PartId } from '../../../ids';
import { SITE } from '../../../model/layout';
import { SUN, THEME, sunDirection } from '../../../theme';
import { DISTANCES } from '../../constants';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { createGround, groundUniforms } from './ground';
import type { PaintJob, Painted } from './paint';
import { paintAway, pixelTexture } from './pixels';
import { siteObjects } from './objects';
import type { PaintId } from './plan';
import { poseShadows, shadowUniforms } from './shadows';
import { skyDome } from './sky';
import { skyClouds } from './clouds';

const SIZES = { detail: 256, preview: 192, full: 2048 } as const;
const PAINTED_SHADE = { dark: 0.5, light: 0.58 } as const;
const LAND_EXPOSURE = { dark: 1, light: 0.9 } as const;
const HEMISPHERE = { dark: 0.4, light: 0.8, skyShare: 0.45 } as const;
const ANCHOR_LIFT = 34;
const NEUTRAL = 0x80;
const BYTE = 0xff;

function job(id: PaintId, size: number): PaintJob {
  const scheme = activeScheme();
  const shade = PAINTED_SHADE[scheme];
  const land = LAND_EXPOSURE[scheme];
  const sun = sunDirection(SUN);
  return { id, size, ground: THEME.ground, sea: THEME.sea, sun, shade, land, scheme };
}

function hemisphere(): HemisphereLight {
  const sky = new Color(THEME.skyZenith).lerp(new Color(THEME.skyHorizon), HEMISPHERE.skyShare);
  return new HemisphereLight(sky, new Color(THEME.ground), HEMISPHERE[activeScheme()]);
}

function blank(id: PaintId): Texture {
  const hex = new Color(THEME.ground).getHex();
  const pixels =
    id === 'detail'
      ? Uint8Array.of(NEUTRAL, NEUTRAL, NEUTRAL, NEUTRAL)
      : Uint8Array.of(hex >> 16, (hex >> 8) & BYTE, hex & BYTE, 0);
  return pixelTexture(1, pixels, id !== 'detail');
}

export function* buildSite(context: PartContext): Steps<SceneUnit> {
  const root = namedGroup('site');
  const maps = new Map<PaintId, Texture>(
    (['detail', 'tile', 'disc'] as const).map((id) => [id, context.tracker.track(blank(id))]),
  );
  const shared = groundUniforms(maps.get('detail') as Texture);
  const shadows = shadowUniforms();
  const ground = createGround(context, shared, shadows, {
    tile: maps.get('tile') as Texture,
    disc: maps.get('disc') as Texture,
  });
  yield;
  const { farm, halls, details } = siteObjects(context);
  root.add(skyDome(context), ...ground.meshes, hemisphere(), farm, halls, details);
  root.add(skyClouds(context));
  const anchors = new Map<PartId, Object3D>([
    ['site', anchorAt(farm, SITE.tankFarm[0], ANCHOR_LIFT, SITE.tankFarm[2])],
  ]);
  const deliver = ({ id, size, pixels }: Painted) => {
    const texture = context.tracker.track(pixelTexture(size, pixels, id !== 'detail'));
    ground.setMap(id, texture);
    maps.get(id)?.dispose();
    maps.set(id, texture);
    context.invalidate();
  };
  const stop = paintAway(
    [
      job('detail', SIZES.detail),
      job('tile', SIZES.preview),
      job('disc', SIZES.preview),
      job('tile', SIZES.full),
      job('disc', SIZES.full),
    ],
    deliver,
  );
  return {
    root,
    anchors,
    setState(state: AssemblyState) {
      poseShadows(shadows, state);
      shared.uTime.value = state.phase;
    },
    update(_delta: number, view: ViewInfo) {
      const near = view.camera.length() < DISTANCES.siteDetailHide;
      if (details.visible === near) return false;
      details.visible = near;
      return true;
    },
    dispose: stop,
  };
}
