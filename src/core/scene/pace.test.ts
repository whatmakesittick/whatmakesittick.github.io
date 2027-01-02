import { describe, expect, it } from 'vitest';
import { Pace, inSteps } from './pace';
import type { Dial } from './pace';

const SLOW = 0.06;
const QUICK = 0.016;
const LEVELS = 3;
const FILMED = 1 / 24;
const HALF_OF_THIRTY = 1 / 20;

class Picture implements Dial {
  level = 0;
  readonly seen: number[] = [0];
  private readonly levels: number;

  constructor(levels = LEVELS) {
    this.levels = levels;
  }

  simplify(): boolean {
    return this.goTo(this.level + 1);
  }

  enrich(): boolean {
    return this.goTo(this.level - 1);
  }

  private goTo(level: number): boolean {
    if (level < 0 || level >= this.levels) return false;
    this.level = level;
    this.seen.push(level);
    return true;
  }
}

function watch(picture: Picture, seconds: number, costs: readonly number[]): Pace {
  const pace = new Pace(picture);
  run(pace, picture, seconds, costs);
  return pace;
}

function run(pace: Pace, picture: Picture, seconds: number, costs: readonly number[]): void {
  for (let time = 0; time < seconds; time += costs[picture.level]) pace.watch(costs[picture.level]);
}

describe('pace', () => {
  it('steps down as far as it helps', () => {
    const picture = new Picture();
    watch(picture, 30, [SLOW * 2, SLOW, QUICK * 1.6]);
    expect(picture.seen).toEqual([0, 1, 2]);
  });

  it('leaves a film of 24 pictures a second in its best quality', () => {
    const picture = new Picture();
    watch(picture, 60, [FILMED, FILMED, FILMED]);
    expect(picture.seen).toEqual([0]);
  });

  it('calls 20 pictures a second slow', () => {
    const picture = new Picture(2);
    watch(picture, 10, [HALF_OF_THIRTY, QUICK]);
    expect(picture.seen).toContain(1);
  });

  it('takes a step back when the cloud was not the cost', () => {
    const picture = new Picture();
    watch(picture, 60, [SLOW, SLOW, SLOW]);
    expect(picture.seen).toEqual([0, 1, 0]);
  });

  it('forgives a few slow frames among quick ones', () => {
    const picture = new Picture();
    const pace = new Pace(picture);
    for (let round = 0; round < 40; round += 1) {
      run(pace, picture, 10 * SLOW, [SLOW]);
      run(pace, picture, 10 * QUICK, [QUICK]);
    }
    expect(picture.seen).toEqual([0]);
  });

  it('comes back up once the frames have been quick for a while', () => {
    const picture = new Picture();
    const pace = watch(picture, 12, [SLOW, QUICK * 1.6, QUICK]);
    expect(picture.level).toBe(1);
    run(pace, picture, 4, [QUICK, QUICK, QUICK]);
    expect(picture.level).toBe(1);
    run(pace, picture, 10, [QUICK, QUICK, QUICK]);
    expect(picture.level).toBe(0);
  });

  it('tries less and less often when the rich picture stays too slow', () => {
    const picture = new Picture(2);
    watch(picture, 100, [SLOW, QUICK]);
    expect(picture.seen.filter((level) => level === 0).length).toBeLessThanOrEqual(5);
    expect(picture.level).toBe(1);
  });

  it('changes nothing when there is only one picture', () => {
    const picture = new Picture(1);
    watch(picture, 60, [SLOW]);
    expect(picture.seen).toEqual([0]);
  });
});

describe('steps', () => {
  it('simplifies one thing after the other and takes the last step back first', () => {
    const [film, cloud] = [new Picture(3), new Picture(2)];
    const steps = inSteps([film, cloud, cloud, film]);
    const levels = () => [film.level, cloud.level];
    expect([steps.simplify(), steps.simplify()]).toEqual([true, true]);
    expect(levels()).toEqual([1, 1]);
    expect(steps.simplify()).toBe(true);
    expect(levels()).toEqual([2, 1]);
    expect(steps.simplify()).toBe(false);
    expect(steps.enrich()).toBe(true);
    expect(levels()).toEqual([1, 1]);
    expect([steps.enrich(), steps.enrich(), steps.enrich()]).toEqual([true, true, false]);
    expect(levels()).toEqual([0, 0]);
  });
});
