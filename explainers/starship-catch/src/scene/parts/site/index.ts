import { Color, HemisphereLight } from 'three';
import type { Object3D } from 'three';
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
import { paintSteps } from './paint';
import type { PaintId, PaintJob, Painted } from './paint';
import { paintAway, pixelTexture } from './pixels';
import { siteObjects } from './objects';
import type { GroundId } from './plan';
import { poseShadows, shadowUniforms } from './shadows';
import { skyDome } from './sky';

const SIZES = { detail: 256, preview: 192, full: 2048 } as const;
const PAINTED_SHADE = { dark: 0.5, light: 0.58 } as const;
const HEMISPHERE = { dark: 0.9, light: 1.1, skyShare: 0.45 } as const;
const ANCHOR_LIFT = 34;

function job(id: PaintId, size: number): PaintJob {
  const shade = PAINTED_SHADE[activeScheme()];
  return { id, size, ground: THEME.ground, sea: THEME.sea, sun: sunDirection(SUN), shade };
}

function hemisphere(): HemisphereLight {
  const sky = new Color(THEME.skyZenith).lerp(new Color(THEME.skyHorizon), HEMISPHERE.skyShare);
  return new HemisphereLight(sky, new Color(THEME.ground), HEMISPHERE[activeScheme()]);
}

function* previewMaps(
  context: PartContext,
): Steps<Record<GroundId, ReturnType<typeof pixelTexture>>> {
  const tile = yield* paintSteps(job('tile', SIZES.preview));
  const disc = yield* paintSteps(job('disc', SIZES.preview));
  return {
    tile: context.tracker.track(pixelTexture(SIZES.preview, tile, true)),
    disc: context.tracker.track(pixelTexture(SIZES.preview, disc, true)),
  };
}

export function* buildSite(context: PartContext): Steps<SceneUnit> {
  const root = namedGroup('site');
  const shared = groundUniforms();
  const shadows = shadowUniforms();
  const detail = yield* paintSteps(job('detail', SIZES.detail));
  shared.uDetail.value = context.tracker.track(pixelTexture(SIZES.detail, detail, false));
  const previews = yield* previewMaps(context);
  const ground = createGround(context, shared, shadows, previews);
  yield;
  const { farm, halls, details } = siteObjects(context);
  root.add(skyDome(context), ...ground.meshes, hemisphere(), farm, halls, details);
  const anchors = new Map<PartId, Object3D>([
    ['site', anchorAt(farm, SITE.tankFarm[0], ANCHOR_LIFT, SITE.tankFarm[2])],
  ]);
  const deliver = ({ id, pixels }: Painted) => {
    if (id === 'detail') return;
    ground.setMap(id, context.tracker.track(pixelTexture(SIZES.full, pixels, true)));
    previews[id].dispose();
    context.invalidate();
  };
  const stop = paintAway([job('tile', SIZES.full), job('disc', SIZES.full)], deliver);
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
