import type { NarrationCue, NarrationScript } from '@core/narration/script';

const AIM = 'aim';
const HEIGHT = 'height';
const SKY = 'sky';
const LATITUDE = 'latitude';

const DISH: readonly NarrationCue[] = [
  { in: 'sections.dish.p1', sentence: 1, steps: [{ play: true }] },
  { in: 'sections.dish.p1', sentence: 5, share: 0.45, steps: [{ reset: true }] },
  { in: 'sections.dish.p3', sentence: 5, steps: [{ drag: AIM, to: 0, seconds: 1.4 }] },
  { in: 'sections.dish.p3', sentence: 6, steps: [{ drag: AIM, to: 40, seconds: 2.4 }] },
  {
    in: 'sections.dish.p3',
    sentence: 7,
    after: true,
    hold: true,
    steps: [
      { drag: AIM, to: -45, seconds: 2.6 },
      { drag: AIM, to: 45, seconds: 2.8 },
      { wait: 0.4 },
      { reset: true },
      { wait: 0.5 },
    ],
  },
  {
    in: 'sections.dish.p4',
    at: 'controls.antennasOptions.one',
    steps: [{ press: 'antennas', value: 'one' }],
  },
  {
    in: 'sections.dish.p4',
    at: 'controls.antennasOptions.few',
    steps: [
      { press: 'antennas', value: 'few' },
      { wait: 2.2 },
      { press: 'antennas', value: 'many' },
    ],
  },
  { in: 'sections.dish.p5', sentence: 0, steps: [{ drag: AIM, to: 55, seconds: 2.6 }] },
  { in: 'sections.dish.p5', sentence: 2, steps: [{ reset: true }] },
];

const LOW: readonly NarrationCue[] = [
  {
    in: 'sections.low.p2',
    sentence: 4,
    share: 0.3,
    steps: [{ drag: HEIGHT, to: 100, seconds: 5 }],
  },
  {
    in: 'sections.low.p3',
    sentence: 2,
    at: 'controls.heightOptions.low',
    steps: [{ press: HEIGHT, value: 'low' }],
  },
  {
    in: 'sections.low.p3',
    sentence: 2,
    at: 'controls.heightOptions.far',
    steps: [{ press: HEIGHT, value: 'far' }],
  },
  { in: 'sections.low.p4', sentence: 2, steps: [{ press: HEIGHT, value: 'low' }] },
  { in: 'sections.low.p4', sentence: 4, steps: [{ press: HEIGHT, value: 'far' }] },
  { in: 'sections.low.p5', sentence: 0, steps: [{ press: HEIGHT, value: 'low' }] },
];

const CHOICE: readonly NarrationCue[] = [
  { in: 'sections.choice.p2', sentence: 2, steps: [{ drag: SKY, to: 240, seconds: 9 }] },
  {
    in: 'sections.choice.p3',
    sentence: 0,
    steps: [{ drag: SKY, to: 0, seconds: 1.2 }, { wait: 0.6 }, { drag: SKY, to: 120, seconds: 12 }],
  },
  {
    in: 'sections.choice.p4',
    sentence: 1,
    steps: [
      { drag: SKY, to: 0, seconds: 1 },
      { drag: SKY, to: 240, seconds: 16 },
    ],
  },
  { in: 'sections.choice.p5', sentence: 0, steps: [{ reset: true }] },
];

const LASER: readonly NarrationCue[] = [
  { in: 'sections.laser.p2', sentence: 0, steps: [{ jump: 'up' }, { play: true }] },
  {
    in: 'sections.laser.p2',
    at: 'controls.routeOptions.near',
    steps: [{ choose: 'route', value: 'near' }],
  },
  { in: 'sections.laser.p3', sentence: 0, steps: [{ choose: 'route', value: 'ocean' }] },
  { in: 'sections.laser.p4', sentence: 0, steps: [{ press: 'race', value: 'short' }] },
  { in: 'sections.laser.p4', sentence: 2, steps: [{ press: 'race', value: 'middle' }] },
  { in: 'sections.laser.p4', sentence: 3, steps: [{ press: 'race', value: 'long' }] },
  { in: 'sections.laser.p5', sentence: 2, steps: [{ choose: 'route', value: 'ocean' }] },
];

const NET: readonly NarrationCue[] = [
  { in: 'sections.net.p1', at: 'controls.netOptions.one', steps: [{ press: 'net', value: 'one' }] },
  {
    in: 'sections.net.p1',
    at: 'controls.netOptions.orbit',
    steps: [{ press: 'net', value: 'orbit' }],
  },
  {
    in: 'sections.net.p2',
    at: 'controls.netOptions.shell',
    steps: [{ press: 'net', value: 'shell' }],
  },
  { in: 'sections.net.p2', at: 'controls.netOptions.all', steps: [{ press: 'net', value: 'all' }] },
  {
    in: 'sections.net.p2',
    sentence: 7,
    after: true,
    hold: true,
    steps: [
      { drag: LATITUDE, to: 0, seconds: 2.2 },
      { drag: LATITUDE, to: 75, seconds: 3.6 },
      { drag: LATITUDE, to: 50, seconds: 1.6 },
      { wait: 0.4 },
    ],
  },
  {
    in: 'sections.net.p3',
    sentence: 2,
    steps: [
      { press: 'net', value: 'shell' },
      { drag: LATITUDE, to: 53, seconds: 1.6 },
    ],
  },
  { in: 'sections.net.p3', sentence: 4, steps: [{ press: 'net', value: 'all' }] },
  { in: 'sections.net.p3', sentence: 5, steps: [{ drag: LATITUDE, to: 44, seconds: 1.6 }] },
  {
    in: 'sections.net.p3',
    sentence: 6,
    steps: [
      { drag: LATITUDE, to: 0, seconds: 1.6 },
      { wait: 0.6 },
      { drag: LATITUDE, to: 60, seconds: 2 },
    ],
  },
  { in: 'sections.net.p3', sentence: 7, steps: [{ drag: LATITUDE, to: 75, seconds: 2.4 }] },
  { in: 'sections.net.p4', sentence: 0, steps: [{ drag: LATITUDE, to: 40, seconds: 2 }] },
];

function stage(block: string, value: string, seconds: number, sentence = 0): NarrationCue {
  return {
    in: block,
    sentence,
    repeat: true,
    steps: [{ press: 'stage', value }, { wait: seconds }],
  };
}

const LIFE: readonly NarrationCue[] = [
  stage('sections.life.title', 'launch', 6.9),
  stage('sections.life.p1', 'launch', 6.9, 2),
  stage('sections.life.p2', 'climb', 7.9),
  stage('sections.life.p3', 'work', 7.9),
  stage('sections.life.p4', 'dodge', 7.9),
  stage('sections.life.p5', 'fall', 10.9),
  { in: 'sections.life.p6', sentence: 0, steps: [{ choose: 'route', value: 'ocean' }] },
];

export const NARRATION: NarrationScript = {
  cues: [...DISH, ...LOW, ...CHOICE, ...LASER, ...NET, ...LIFE],
};
