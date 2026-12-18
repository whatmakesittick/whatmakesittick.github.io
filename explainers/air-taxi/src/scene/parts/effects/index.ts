import { Group } from 'three';
import type { Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { Scheme } from '@core/theme';
import type { FlightReading, PartId, ViewOptions } from '../../../ids';
import { SPIN_UP_RPM } from '../../../model/motion';
import type { PartContext } from '../context';
import type { DiscFrame, EffectSources, EffectsPart } from '../types';
import { createViewportUniform, quadGeometry } from './arrows';
import { ForceArrows } from './forces';
import { paletteOf } from './palette';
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
  const forces = new ForceArrows(
    context,
    quadGeometry(context),
    viewport,
    paletteOf(context.scheme),
  );
  yield;
  const streams = new AirStreams(context, viewport);
  const shadow = new AircraftShadow(context);
  yield;
  forcesGroup.add(forces.group, streams.group);
  worldGroup.add(shadow.mesh);

  const setScheme = (scheme: Scheme): void => {
    const palette = paletteOf(scheme);
    forces.restyle(palette);
    streams.restyle(palette);
    shadow.restyle(palette);
    context.invalidate();
  };
  setScheme(context.scheme);

  const labels = new Map<PartId, Object3D>([
    ['liftArrows', forces.anchor],
    ['airflow', streams.anchor],
  ]);

  return {
    worldGroup,
    forcesGroup,
    labels,
    setScheme,
    update(flight: FlightReading, view: ViewOptions, deltaSeconds: number, playing: boolean) {
      const discs = sources.discFrames();
      forces.group.visible = view.forces;
      if (view.forces) forces.update(flight, discs);
      streams.group.visible = view.airflow;
      const groundY = sources.groundHeightAt(flight.worldX, 0) - flight.worldY;
      shadow.update(flight, discs, sources, meanSpin(discs));
      return view.airflow && streams.update(flight, discs, groundY, deltaSeconds, playing);
    },
    dispose() {
      worldGroup.removeFromParent();
      forcesGroup.removeFromParent();
    },
  };
}
