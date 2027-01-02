import { describe, expect, it } from 'vitest';
import type { ShaderMaterial, Vector4 } from 'three';
import { runNow } from '@core/scene/pacing';
import { MATURE } from './skyState';
import type { SkyState } from './skyState';
import { Streams, firstAir } from './streams';

const FRAME_S = 1 / 60;
const AIR = { warm: 1, cool: 1, ring: 0, sinking: 0 };

function skyWith(storm: Partial<SkyState['storm']>, air = AIR): SkyState {
  return { ...MATURE, storm: { ...MATURE.storm, ...storm }, air };
}

function build(stillness = false): Streams {
  const first = skyWith({});
  const streams = new Streams('software', first, runNow(firstAir(first)), {}, stillness);
  streams.take(first);
  return streams;
}

function shownOf(streams: Streams): number {
  return ((streams.mesh.material as ShaderMaterial).uniforms.uShown.value as Vector4).x;
}

function framesUntilStill(streams: Streams): number {
  let frames = 0;
  while (streams.update(FRAME_S) && frames < 500) frames += 1;
  return frames;
}

describe('streams', () => {
  it('rests while the storm keeps its shape', () => {
    expect(build().update(FRAME_S)).toBe(false);
  });

  it('works out the air of a changed storm over several frames and keeps it in view', () => {
    const streams = build();
    streams.take(skyWith({ baseM: 1500 }));
    expect(streams.update(FRAME_S)).toBe(true);
    expect(shownOf(streams)).toBe(1);
    expect(framesUntilStill(streams)).toBeGreaterThan(5);
  });

  it('fades out before the air round the ring takes over', () => {
    const streams = build();
    streams.take(skyWith({ gathered: 1 }));
    streams.update(FRAME_S);
    expect(shownOf(streams)).toBeLessThan(1);
    framesUntilStill(streams);
    expect(shownOf(streams)).toBe(1);
  });

  it('changes at once for readers who want no motion', () => {
    const streams = build(true);
    streams.take(skyWith({ gathered: 1 }));
    expect(framesUntilStill(streams)).toBeLessThan(4);
  });

  it('waits with the work until the air is shown', () => {
    const streams = build();
    streams.take(skyWith({ baseM: 1500 }, { ...AIR, warm: 0, cool: 0 }));
    expect(streams.update(FRAME_S)).toBe(false);
  });
});
