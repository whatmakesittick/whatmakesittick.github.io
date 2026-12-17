import { Group, Vector3 } from 'three';
import type { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { Scheme } from '@core/theme';
import type { FlightReading, PartId, ViewOptions } from '../../../ids';
import { SPIN_UP_RPM } from '../../../model/motion';
import type { PartContext } from '../context';
import type { DiscFrame, EffectSources, EffectsPart } from '../types';
import { createViewportUniform, quadGeometry } from './arrows';
import { DOWNWASH, NOISE_TILE_PX, SOFTWARE_SHARE } from './constants';
import { Downwash } from './downwash';
import { ForceArrows } from './forces';
import { noiseTile } from './noise';
import { paletteOf, schemeOfSun } from './palette';
import { AircraftShadow } from './shadow';
import { AirStreams } from './streams';

function meanSpin(discs: readonly DiscFrame[]): number {
  let total = 0;
  for (const disc of discs) total += disc.stopped ? 0 : Math.min(1, disc.rpm / SPIN_UP_RPM);
  return discs.length > 0 ? total / discs.length : 0;
}

export function* buildEffects(context: PartContext, sources: EffectSources): Steps<EffectsPart> {
  const worldGroup = new Group();
  const forcesGroup = new Group();
  const viewport = createViewportUniform();
  let scheme: Scheme = context.scheme;
  let palette = paletteOf(scheme);
  const sun = new Vector3().copy(sources.sunDirection());
  const forces = new ForceArrows(context, quadGeometry(context), viewport, palette);
  yield;
  const streams = new AirStreams(context, viewport, context.software, SOFTWARE_SHARE);
  yield;
  const noise = context.tracker.track(noiseTile(NOISE_TILE_PX));
  yield;
  const puffs = context.software ? Math.round(DOWNWASH.puffs * SOFTWARE_SHARE) : DOWNWASH.puffs;
  const downwash = new Downwash(context, viewport, noise, puffs, context.software);
  const shadow = new AircraftShadow(context);
  yield;
  forcesGroup.add(forces.group, streams.group);
  worldGroup.add(shadow.mesh, downwash.points);

  const restyle = (): void => {
    palette = paletteOf(scheme);
    forces.restyle(palette);
    streams.restyle(palette);
    downwash.restyle(palette, sun);
    shadow.restyle(palette);
    context.invalidate();
  };

  const followScheme = (): void => {
    const current = sources.sunDirection();
    if (current.equals(sun)) return;
    sun.copy(current);
    const next = schemeOfSun(sun);
    if (next === scheme) return;
    scheme = next;
    restyle();
  };

  restyle();

  const labels = new Map<PartId, Object3D>([
    ['liftArrows', forces.anchor],
    ['airflow', streams.anchor],
  ]);

  return {
    worldGroup,
    forcesGroup,
    labels,
    update(flight: FlightReading, view: ViewOptions, deltaSeconds: number, playing: boolean) {
      followScheme();
      const discs = sources.discFrames();
      const spin = meanSpin(discs);
      forces.group.visible = view.forces;
      if (view.forces) forces.update(flight, discs);
      streams.group.visible = view.airflow;
      const groundY = sources.groundHeightAt(flight.worldX, 0) - flight.worldY;
      const flowing = view.airflow && streams.update(flight, discs, groundY, deltaSeconds, playing);
      const rolling = downwash.update(flight, sources, spin, deltaSeconds, playing);
      shadow.update(flight, discs, sources, spin);
      return flowing || rolling;
    },
    dispose() {
      worldGroup.removeFromParent();
      forcesGroup.removeFromParent();
    },
  };
}
