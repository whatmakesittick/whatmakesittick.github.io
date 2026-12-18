import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { FlightReading, PartId, ViewOptions } from '../ids';
import { PART_IDS } from '../ids';
import { flightAt } from '../model/flight';
import { GROUND_Y, segmentDistance, podSegment } from '../model/layout';
import { AircraftLabelAnchors, nearSide } from './labelAnchors';

const VIEW: ViewOptions = { forces: false, airflow: true, cutaway: false, labels: true };
const HOVER_S = 8;
const CRUISE_S = 70;
const FAILURE_S = 150;
const RIGHT_CAMERA_Z = 20;
const LEFT_CAMERA_Z = -20;
const POD_SKIN_REACH_M = 0.1;
const EFFECT_IDS: readonly PartId[] = ['liftArrows', 'airflow', 'vertiport'];

function placed(flight: FlightReading, view = VIEW, cameraZ = RIGHT_CAMERA_Z) {
  const anchors = new AircraftLabelAnchors(flight);
  anchors.place(flight, view, cameraZ, 0);
  const at = (id: PartId) => anchors.labels.get(id)?.getWorldPosition(new Vector3());
  const shown = (id: PartId) => anchors.labels.get(id)?.visible;
  return { at, shown };
}

describe('aircraft label anchors', () => {
  it('anchors every aircraft part the effects and the world do not', () => {
    const { at } = placed(flightAt(HOVER_S, 'allSix', 0));
    PART_IDS.filter((id) => !EFFECT_IDS.includes(id)).forEach((id) => expect(at(id)).toBeDefined());
  });

  it('switches to the side facing the camera only past a margin', () => {
    expect(nearSide(1, 0, -1)).toBe(1);
    expect(nearSide(-1, 0, 1)).toBe(-1);
    expect(nearSide(0.2, 0, -1)).toBe(-1);
  });

  it('puts the pod tags on the pods of the near side', () => {
    const flight = flightAt(HOVER_S, 'allSix', 0);
    [RIGHT_CAMERA_Z, LEFT_CAMERA_Z].forEach((cameraZ) => {
      const { at } = placed(flight, VIEW, cameraZ);
      const side = Math.sign(cameraZ);
      const tip = side > 0 ? 4 : 1;
      const tail = side > 0 ? 6 : 5;
      const pods: readonly [PartId, 1 | 4 | 5 | 6][] = [
        ['wingtipPod', tip],
        ['tailPod', tail],
      ];
      pods.forEach(([id, station]) => {
        const point = at(id)!;
        expect(Math.sign(point.z)).toBe(side);
        const segment = podSegment(station, flight.podTilt[station - 1]);
        const gap = segmentDistance([point.x, point.y, point.z], segment) - segment.radius;
        expect(gap).toBeLessThan(POD_SKIN_REACH_M);
      });
    });
  });

  it('keeps the downwash tag above the pad', () => {
    const flight = flightAt(0, 'allSix', 0);
    expect(placed(flight).at('downwash')!.y).toBeGreaterThan(GROUND_Y - flight.height);
  });

  it('puts the stopped tail tag on the right tail pod from either side', () => {
    const flight = flightAt(FAILURE_S, 'twoStopped', 0);
    [RIGHT_CAMERA_Z, LEFT_CAMERA_Z].forEach((cameraZ) => {
      const point = placed(flight, VIEW, cameraZ).at('stoppedTail')!;
      const segment = podSegment(6, flight.podTilt[5]);
      const gap = segmentDistance([point.x, point.y, point.z], segment) - segment.radius;
      expect(gap).toBeLessThan(POD_SKIN_REACH_M);
    });
  });

  it('shows the stopped tags only on stopped propellers', () => {
    const stopped = placed(flightAt(FAILURE_S, 'twoStopped', 0));
    const running = placed(flightAt(FAILURE_S, 'allSix', 0));
    (['stoppedInboard', 'stoppedTail'] as const).forEach((id) => {
      expect(stopped.shown(id)).toBe(true);
      expect(running.shown(id)).toBe(false);
    });
  });

  it('swaps the cabin tag for the seats when the cabin opens', () => {
    const flight = flightAt(CRUISE_S, 'allSix', 0);
    const closed = placed(flight);
    const open = placed(flight, { ...VIEW, cutaway: true });
    expect([closed.shown('cabin'), closed.shown('seats'), closed.shown('battery')]).toEqual([
      true,
      false,
      false,
    ]);
    expect([open.shown('cabin'), open.shown('seats'), open.shown('battery')]).toEqual([
      false,
      true,
      true,
    ]);
  });
});
