import { Vector4 } from 'three';
import { smoothstep } from '@core/math';
import type { AssemblyState } from '../../../ids';
import { MOMENT_UNITS, NOSE_RE, tailAt } from '../../../model';
import { level } from '../context';
import { onTheStage } from '../tracing';
import { flareOf, glowSpots } from './ringRows';

const BUBBLE = { full: 0.02, high: 1.7, long: 4.2, least: 0.4 } as const;
const CUT_FULL = 0.03;
const JET_FADES_S = { from: 330, to: 480 } as const;
const CUT_AT_SNAP = tailAt(MOMENT_UNITS.snap, 0, true).cut;
const FLASH = {
  first: { power: 1.3, seconds: 20 },
  rest: { power: 0.42, seconds: 200 },
} as const;

function flashAt(seconds: number, cut: number): number {
  const { first, rest } = FLASH;
  const age = Math.max(seconds, 0);
  return (
    Math.min(cut / CUT_AT_SNAP, 1) *
    (first.power * Math.exp(-age / first.seconds) + rest.power * Math.exp(-age / rest.seconds))
  );
}

export function plasmaReading() {
  const uniforms = {
    uTravel: level(),
    uStretch: level(),
    uCut: level(),
    uKnot: { value: new Vector4() },
    uJet: { value: new Vector4() },
    uBubble: { value: new Vector4() },
    uGlow: { value: [new Vector4(), new Vector4()] },
  };
  return {
    uniforms,
    show(
      state: AssemblyState,
      { tail, wind }: Pick<AssemblyState, 'tail' | 'wind'>,
      travelRe: number,
    ): void {
      const { seconds } = state;
      const squeeze = wind.noseRe / NOSE_RE;
      const [knotX, knotY] = onTheStage([-tail.xLineRe * squeeze, 0], wind.noseRe);
      const jet = tail.jet * (1 - smoothstep(seconds, JET_FADES_S.from, JET_FADES_S.to));
      const bubble = Math.min(tail.island / BUBBLE.full, 1);
      const size = BUBBLE.least + (1 - BUBBLE.least) * bubble;
      uniforms.uTravel.value = travelRe;
      uniforms.uStretch.value = tail.stretch;
      uniforms.uCut.value = Math.min(tail.cut / CUT_FULL, 1);
      uniforms.uKnot.value.set(knotX, knotY, flashAt(seconds, tail.cut), 0);
      uniforms.uJet.value.set(tail.jetRe * squeeze, 0, jet, 0);
      uniforms.uBubble.value.set(
        tail.plasmoidRe * squeeze,
        BUBBLE.high * size,
        bubble,
        BUBBLE.long * size,
      );
      const flare = flareOf(state);
      glowSpots(state).forEach(({ x, y, z }, pole) => {
        uniforms.uGlow.value[pole].set(x, y, z, flare);
      });
    },
  };
}
