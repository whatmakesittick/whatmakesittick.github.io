import { Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { PartId } from '../ids';
import { OPENING, assemblyStateOf } from '../model/assemblyState';
import { unitOf } from '../model/clock';
import { LabelPins } from './labelPins';
import { edgeAt } from './outline';

const HEIGHT_M = 300;
const STATE = assemblyStateOf({ ...OPENING, preset: 'funnel' }, unitOf('cone'));

function pinned(turnDeg: number) {
  const parts: readonly PartId[] = ['funnel', 'wallCloud'];
  const anchors = new Map(parts.map((part) => [part, new Object3D()]));
  anchors.forEach((anchor) => anchor.position.set(10, HEIGHT_M, 20));
  const pins = new LabelPins(anchors);
  const camera = new PerspectiveCamera();
  camera.rotation.y = (turnDeg * Math.PI) / 180;
  pins.follow(STATE, camera);
  return pins.pins;
}

describe('the pins of the labels', () => {
  const edge = edgeAt('funnel', STATE, HEIGHT_M);

  it('stand at the edge of the funnel as the reader sees it, from every side', () => {
    const front = pinned(0).get('funnel')?.position;
    expect(front?.x).toBeCloseTo(10 + edge);
    expect(front?.z).toBeCloseTo(20);
    const side = pinned(90).get('funnel')?.position;
    expect(side?.x).toBeCloseTo(10);
    expect(side?.z).toBeCloseTo(20 - edge);
  });

  it('follow the other anchors as they are', () => {
    expect(pinned(40).get('wallCloud')?.position.toArray()).toEqual([10, HEIGHT_M, 20]);
  });
});
