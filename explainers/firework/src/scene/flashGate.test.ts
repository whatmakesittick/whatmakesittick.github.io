import { describe, expect, it } from 'vitest';
import { flashAt } from '../model/phases';
import { SPEED_RANGE } from '../model/playback';
import { FLASH_REST_S, FlashGate } from './flashGate';

const FRAME_S = 0.02;
const FROM = 18.6;
const TO = 21;

function play(gate: FlashGate, speed: number, seconds = (TO - FROM) / speed): number[] {
  return Array.from({ length: Math.ceil(seconds / FRAME_S) }, (_, frame) =>
    gate.advance(flashAt(FROM + frame * FRAME_S * speed), FRAME_S),
  );
}

function flashes(strengths: readonly number[]): number {
  return strengths.filter((strength, index) => strength > 0 && (strengths[index - 1] ?? 0) === 0)
    .length;
}

describe('firework flash gate', () => {
  it.each([0.5, 1, SPEED_RANGE.max])('follows the show at speed %s', (speed) => {
    const strengths = play(new FlashGate(), speed);
    expect(flashes(strengths)).toBe(1);
    expect(Math.max(...strengths)).toBeGreaterThan(0.95);
    expect(strengths.at(-1)).toBe(0);
  });

  it('never gives more than one flash a second, however fast the scrubber shakes', () => {
    const gate = new FlashGate();
    const shaken = Array.from({ length: 500 }, (_, frame) =>
      gate.advance(frame % 6 < 3 ? 1 : 0, FRAME_S),
    );
    expect(flashes(shaken)).toBeLessThanOrEqual((500 * FRAME_S) / FLASH_REST_S);
    const half = new FlashGate();
    const trembling = Array.from({ length: 500 }, (_, frame) =>
      half.advance(frame % 6 < 3 ? 1 : 0.3, FRAME_S),
    );
    const rises = trembling.filter((strength, index) => strength > (trembling[index - 1] ?? 0));
    expect(Math.max(...rises)).toBe(trembling.reduce((most, now) => Math.max(most, now), 0));
    expect(trembling.slice(40).every((strength) => strength === trembling[40])).toBe(true);
  });

  it('stays dark for a second after a repeated chip, then is ready again', () => {
    const gate = new FlashGate();
    play(gate, 2);
    expect(Math.max(...play(gate, 2, 0.5))).toBe(0);
    for (let time = 0; time < FLASH_REST_S; time += FRAME_S) gate.advance(0, FRAME_S);
    expect(Math.max(...play(gate, 2))).toBeGreaterThan(0.9);
  });

  it('rises softly on a jump into the flash and asks for frames until it is there', () => {
    const gate = new FlashGate();
    const first = gate.advance(1, FRAME_S);
    expect(first).toBeLessThan(0.2);
    expect(gate.moving).toBe(true);
    for (let frame = 0; frame < 12; frame += 1) gate.advance(1, FRAME_S);
    expect(gate.advance(1, FRAME_S)).toBe(1);
    expect(gate.moving).toBe(false);
  });

  it('gives no flash to readers who asked for less motion', () => {
    const gate = new FlashGate(true);
    expect(Math.max(...play(gate, 1))).toBe(0);
    gate.advance(1, FRAME_S);
    expect(gate.moving).toBe(false);
  });
});
