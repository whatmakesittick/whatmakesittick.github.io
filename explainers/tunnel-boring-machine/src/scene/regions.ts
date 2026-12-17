import { Box3, Vector3 } from 'three';
import type { RegionId, RunReading } from '../ids';
import { regionBox } from '../model/layout';

export function surfaceTop(run: RunReading): number {
  return (run.surface.waterY ?? run.surface.groundY) - run.axisY;
}

export function regionOf(id: RegionId, run: RunReading): Box3 {
  const spec = regionBox(id, { distance: run.distance, surfaceTop: surfaceTop(run) });
  return new Box3(new Vector3(...spec.min), new Vector3(...spec.max));
}
