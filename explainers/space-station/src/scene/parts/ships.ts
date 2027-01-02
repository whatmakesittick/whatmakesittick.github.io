import { FULL_TURN } from '@core/math';
import type { ScenePoint } from '../../model/frame';
import { SHIPS, SHIP_WING_SPAN } from '../../model/layout';
import type { ShipId } from '../../model/layout';
import { LOOKS } from '../finishes';
import { pose } from '../geometry/bin';
import type { Look } from '../geometry/bin';
import { onDrum, platedDrum } from '../geometry/plates';
import type { Profile } from '../geometry/shapes';
import { sheetRows } from '../geometry/sheetRows';
import { between } from './fittings';
import { button, inPlace, moved, placeLength, railAlong, ring } from './moduleKit';
import type { Kit, KitBuilder } from './moduleKit';
import { SHELL, TONES } from './moduleLooks';

const UP: ScenePoint = [0, 1, 0];
const BASE: ScenePoint = [0, 0, 0];

const CAPSULE: Profile = [
  [0.45, 0.98],
  [0.75, 1.08],
  [1.5, 1.27],
  [2.6, 1.55],
  [3.5, 1.77],
  [4, 1.88],
  [4.25, 1.92],
];
const TRUNK = { from: 4.45, to: 8.1, radius: 1.86 } as const;

const TRUNK_SKIN = { columns: 9, rows: 6, seam: 0.012, smooth: 5, sides: 72 } as const;

function trunkSkin(kit: Kit): void {
  const { metal } = kit.bins;
  const { columns, seam, smooth, sides } = TRUNK_SKIN;
  const rows = kit.rich ? TRUNK_SKIN.rows : TRUNK_SKIN.rows / 2;
  const { from, to, radius } = TRUNK;
  const half = FULL_TURN / 2;
  metal.revolve(
    TONES.shipWhite,
    BASE,
    UP,
    [
      [from, radius],
      [to, radius],
    ],
    kit.rich ? sides / 2 : sides / 6,
    { start: half, arc: half },
  );
  const step = half / columns;
  const tall = (to - from) / rows;
  for (let column = 0; column < columns; column += 1)
    for (let row = 0; row < rows; row += 1)
      metal.revolve(
        TONES.trunkCells,
        BASE,
        UP,
        [
          [from + row * tall + seam, radius],
          [from + (row + 1) * tall - seam, radius],
        ],
        kit.rich ? smooth : 1,
        { start: column * step + seam / 2, arc: step - seam, shade: between(kit.random, 0.7, 1.4) },
      );
}

const capsuleRadius = (along: number): number => 1.2 + (along - 1.2) * 0.265;

const DOOR = { from: 1.78, to: 2.9, half: 0.27, seam: 0.02 } as const;
const PANE = { along: 2.3, swing: 0.44, rim: 0.2, glass: 0.165 } as const;

function dragonDoor(place: Kit, angle: number): void {
  const { metal } = place.bins;
  const { from, to, half, seam } = DOOR;
  const panel = (look: Look, grown: number, lift: number): void => {
    metal.revolve(
      look,
      BASE,
      UP,
      [from - grown, to + grown].map((along) => [along, capsuleRadius(along) + lift] as const),
      10,
      { start: Math.PI / 2 - angle - half - grown / 1.5, arc: 2 * (half + grown / 1.5) },
    );
  };
  panel(TONES.recess, seam, 0.012);
  panel(TONES.shipWhite, 0, 0.018);
  for (const swing of [-PANE.swing, PANE.swing]) {
    const radius = capsuleRadius(PANE.along);
    button(metal, LOOKS.greyPaint, radius, angle + swing, PANE.along, PANE.rim, 0.02);
    button(metal, TONES.litGlass, radius, angle + swing, PANE.along, PANE.glass, 0.028);
  }
}

function dragon(kit: Kit): void {
  const place = inPlace(kit, SHIPS.dragon);
  const { metal, fine } = place.bins;
  const sides = kit.rich ? 72 : 24;
  metal.revolve(
    LOOKS.greyPaint,
    BASE,
    UP,
    [
      [0, 0.78],
      [0.3, 0.8],
      [0.46, 0.97],
    ],
    sides,
  );
  metal.revolve(TONES.shipWhite, BASE, UP, CAPSULE, sides);
  metal.revolve(
    LOOKS.machined,
    BASE,
    UP,
    [
      [4.25, 1.94],
      [4.42, 1.94],
    ],
    sides,
  );
  metal.revolve(
    TONES.heatShield,
    BASE,
    UP,
    [
      [4.42, 1.9],
      [4.5, 1.78],
    ],
    sides,
  );
  for (let i = 0; i < 4; i += 1) {
    const angle = ((i + 0.5) / 4) * FULL_TURN;
    metal.strut(TONES.shipWhite, onDrum(1.12, angle, 1.35), onDrum(1.62, angle, 4.05), 0.24, {
      sides: 16,
      endRadius: 0.5,
      capped: true,
    });
    for (const swing of [-0.13, 0.13])
      button(metal, TONES.recess, 1.83, angle + swing, 3.25, 0.13, 0.04);
    metal.box(TONES.shipWhite, onDrum(TRUNK.radius + 0.32, angle, 7.2), [0.66, 1.5, 0.05], {
      turn: [0, -angle, 0],
    });
  }
  for (const [angle, along, size] of [
    [-0.9, 0.95, 0.1],
    [-0.65, 0.95, 0.1],
  ])
    button(metal, TONES.recess, capsuleRadius(along), angle, along, size, 0.03);
  for (const side of [0, Math.PI]) dragonDoor(place, side);
  trunkSkin(place);
  ring(
    metal,
    LOOKS.greyPaint,
    { from: TRUNK.from, to: TRUNK.to, radius: TRUNK.radius - 0.05 },
    sides,
  );
  metal.strut(TONES.recess, [0, TRUNK.to - 0.6, 0], [0, TRUNK.to - 0.5, 0], TRUNK.radius - 0.06, {
    sides: 28,
    capped: true,
  });
  const cone = moved(place, pose([1.22, 0.62, 0], [0, 0, -1.22])).bins.metal;
  const dome: Profile = [
    [0, 0.98],
    [0.35, 0.92],
    [0.75, 0.7],
    [1.05, 0.38],
    [1.15, 0],
  ];
  cone.revolve(TONES.shipWhite, [0.98, 0, 0], [0.98, 1, 0], dome, kit.rich ? 48 : 16);
  cone.strut(LOOKS.darkMetal, [0.98, 0.08, 0], [0.98, 0.03, 0], 0.95, { sides: 48, capped: true });
  cone.strut(TONES.recess, [0.98, 0.04, 0], [0.98, 0, 0], 0.58, { sides: 32, capped: true });
  for (const z of [-0.66, 0.66]) cone.box(LOOKS.goldBar, [0.86, 0.01, z], [0.2, 0.07, 0.16]);
  fine.box(LOOKS.greyPaint, [1, 0.45, 0], [0.3, 0.2, 0.4]);
}

const GORES = 28;
const FAN = { radius: 1.86, hub: 0.14 } as const;

const LEAF_STEPS = 3;

function fan(kit: Kit): void {
  const { metal } = kit.bins;
  const gores = kit.rich ? GORES : GORES / 2;
  const step = FULL_TURN / gores;
  for (let i = 0; i < gores; i += 1) {
    const angle = (i + 0.5) * step;
    const width = 2 * Math.tan(step / 2) * FAN.radius;
    const wedge = pose([0, 0, 0], [0, -angle, 0]).multiply(
      pose([0, 0, 0], [i % 2 ? 0.05 : -0.05, 0, 0]),
    );
    const leaf = metal.at(wedge);
    for (let k = 0; k < LEAF_STEPS; k += 1) {
      const t = (k + 0.5) / LEAF_STEPS;
      leaf.box(
        TONES.fanDark,
        [FAN.radius * t, 0, 0],
        [FAN.radius / LEAF_STEPS + 0.01, 0.02, width * t * 1.06],
        { shade: between(kit.random, 0.8, 1.25) },
      );
    }
    for (let k = 1; k < 7; k += kit.rich ? 1 : 2)
      leaf.box(
        TONES.fanOrange,
        [FAN.radius * (0.12 + k * 0.125), 0, 0],
        [between(kit.random, 0.08, 0.2), 0.03, 0.04 + k * 0.012],
        { shade: between(kit.random, 0.45, 1.1) },
      );
  }
  metal.strut(LOOKS.aluminium, [0, -0.08, 0], [0, 0.08, 0], FAN.hub, { sides: 14, capped: true });
}

function cygnus(kit: Kit): void {
  const place = inPlace(kit, SHIPS.cygnus);
  const length = placeLength(SHIPS.cygnus);
  const radius = SHIPS.cygnus.diameter / 2;
  const { plate, metal } = place.bins;
  const segments = kit.rich ? 7 : 3;
  platedDrum(
    plate,
    SHELL.cygnus,
    kit.random,
    { from: 0.25, to: 0.7, radius: 1.05, endRadius: radius },
    { around: 10, along: 1, segments, tilt: 0.01, spread: 0.06, cells: [8, 10, 14] },
  );
  platedDrum(
    plate,
    SHELL.cygnus,
    kit.random,
    { from: 0.7, to: length - 1.9, radius },
    { around: 10, along: 4, segments, tilt: 0.012, spread: 0.07, cells: [8, 10, 14] },
  );
  ring(metal, TONES.recess, { from: 0, to: 0.26, radius: 1.04 }, 24);
  ring(
    metal,
    LOOKS.machined,
    { from: length - 1.9, to: length - 1.76, radius: radius + 0.03 },
    70,
    true,
  );
  platedDrum(
    plate,
    LOOKS.greyPaint,
    kit.random,
    { from: length - 1.76, to: length - 0.25, radius: radius * 0.97 },
    { around: 10, along: 1, segments, tilt: 0.02, spread: 0.12, cells: [3, 9, 8, 15] },
  );
  metal.revolve(
    TONES.discBlue,
    BASE,
    UP,
    [
      [length - 0.25, radius * 0.97],
      [length - 0.22, radius * 0.9],
      [length - 0.2, 0.45],
      [length - 0.3, 0.3],
    ],
    kit.rich ? 70 : 24,
  );
  metal.strut(LOOKS.darkMetal, [0, length - 0.35, 0], [0, length, 0], 0.16, {
    sides: 18,
    endRadius: 0.3,
    capped: true,
  });
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * FULL_TURN;
    metal.box(
      i % 3 ? LOOKS.greyPaint : TONES.adapter,
      onDrum(0.98 + (i % 2) * 0.2, angle, length - 0.16),
      [0.26, 0.14, 0.3],
      { turn: [0, -angle, 0] },
    );
  }
  for (const side of [-1, 1]) {
    metal.strut(
      LOOKS.aluminium,
      [0, length - 0.9, side * radius * 0.95],
      [0, length - 0.9, side * (radius + 0.3)],
      0.07,
    );
    fan(
      moved(place, pose([0, length - 0.9, side * (radius + 0.25 + FAN.radius)], [0.12, 0, 0.08])),
    );
  }
}

interface Ferry {
  readonly upper: Look;
  readonly lower: Look;
  readonly round: boolean;
}

function ferry(kit: Kit, id: ShipId, { upper, lower, round }: Ferry): void {
  const place = inPlace(kit, SHIPS[id]);
  const length = placeLength(SHIPS[id]);
  const { patch, metal, fine } = place.bins;
  const segments = kit.rich ? 28 : 12;
  const scale = length / 7.4;
  const at = (along: number): number => along * scale;
  const front: Profile = round
    ? [
        [0.2, 0.62],
        [0.45, 0.82],
        [0.8, 1.02],
        [1.3, 1.12],
        [1.8, 1.06],
        [2.2, 0.86],
        [2.45, 0.7],
      ]
    : [
        [0.2, 0.62],
        [0.5, 0.9],
        [0.85, 1.08],
        [1.9, 1.1],
        [2.3, 0.94],
        [2.45, 0.76],
      ];
  const bell: Profile = round
    ? [
        [2.45, 0.7],
        [2.62, 0.82],
        [3.2, 0.98],
        [4, 1.07],
        [4.4, 1.09],
      ]
    : [
        [2.45, 0.76],
        [2.7, 0.94],
        [3.4, 1.06],
        [4.4, 1.09],
      ];
  const scaled = (profile: Profile): Profile =>
    profile.map(([along, radius]) => [at(along), radius]);
  patch.revolve(upper, BASE, UP, scaled(front), segments, {
    uv: [2, 0.7],
    uvOffset: [kit.random(), kit.random()],
  });
  patch.revolve(upper, BASE, UP, scaled(bell), segments, {
    uv: [2, 0.6],
    shade: 0.85,
    uvOffset: [kit.random(), kit.random()],
  });
  metal.revolve(
    lower,
    BASE,
    UP,
    scaled([
      [4.4, 1.1],
      [4.75, 1.12],
      [6.1, 1.12],
      [6.85, 1.34],
      [7.1, 1.36],
    ]),
    segments,
  );
  metal.revolve(
    TONES.adapter,
    BASE,
    UP,
    scaled([
      [7.1, 1.37],
      [7.18, 1.3],
      [7.05, 0.9],
      [7, 0.4],
    ]),
    segments,
  );
  ring(metal, LOOKS.greyPaint, { from: 0, to: at(0.28), radius: 0.66 }, segments, true);
  for (const along of [4.42, 4.75, 6.1])
    ring(
      metal,
      LOOKS.darkMetal,
      { from: at(along) - 0.03, to: at(along) + 0.03, radius: 1.14 },
      segments,
      true,
    );
  metal.strut(LOOKS.darkMetal, [0, at(6.95), 0], [0, at(7.4), 0], 0.18, {
    sides: 16,
    endRadius: 0.36,
    capped: true,
  });
  for (let i = 0; i < 4; i += 1) {
    const angle = ((i + 0.5) / 4) * FULL_TURN;
    metal.strut(LOOKS.darkMetal, onDrum(0.75, angle, at(7)), onDrum(0.75, angle, at(7.2)), 0.07, {
      sides: 8,
      endRadius: 0.1,
      capped: true,
    });
    railAlong(place, 1.12, angle, at(4.9), at(5.8));
    fine.box(LOOKS.greyPaint, onDrum(1.12, angle + 0.6, at(1.5)), [0.22, 0.3, 0.3], {
      turn: [0, -angle - 0.6, 0],
    });
  }
  const root = 1.55;
  const tip = SHIP_WING_SPAN / 2;
  for (const turn of [0, Math.PI]) {
    const wing = moved(place, pose([0, at(5.5), 0], [0, turn + Math.PI / 4, 0])).bins;
    const panels = 4;
    const pitch = (tip - root) / panels;
    wing.metal.strut(LOOKS.aluminium, [1, 0, 0], [root, 0, 0], 0.05);
    for (let i = 0; i < panels; i += 1) {
      const from = root + i * pitch + 0.03;
      const to = root + (i + 1) * pitch - 0.03;
      for (const facing of [1, -1] as const) {
        const sheet = sheetRows({
          from,
          to,
          rows: 2,
          left: -0.66,
          right: 0.66,
          facing,
          fold: 0,
          wander: 0.01,
          repeat: 0.6,
          seed: i + 2,
        });
        if (facing > 0) wing.cells.add(sheet, TONES.arrayBlue, { uv: [0.4, 1], shade: 0.85 });
        else wing.metal.add(sheet, LOOKS.darkMetal, { shade: 0.85 });
        sheet.dispose();
      }
      for (const z of [-0.67, 0.67])
        wing.metal.box(LOOKS.aluminium, [(from + to) / 2, 0, z], [to - from, 0.05, 0.04]);
      for (const x of [from, to]) wing.metal.box(LOOKS.aluminium, [x, 0, 0], [0.04, 0.05, 1.34]);
      wing.metal.strut(LOOKS.aluminium, [from, -0.03, -0.64], [to, -0.03, 0.64], 0.018, {
        sides: 4,
      });
      wing.metal.strut(LOOKS.aluminium, [from, -0.03, 0.64], [to, -0.03, -0.64], 0.018, {
        sides: 4,
      });
    }
  }
}

const PROGRESS: Ferry = { upper: TONES.shipCloth, lower: TONES.shipGrey, round: false };
const SOYUZ: Ferry = { upper: TONES.shipDark, lower: TONES.shipGrey, round: true };

export const SHIP_BUILDERS: readonly KitBuilder[] = [
  dragon,
  cygnus,
  (kit) => ferry(kit, 'progress95', PROGRESS),
  (kit) => ferry(kit, 'progress96', PROGRESS),
  (kit) => ferry(kit, 'progress97', PROGRESS),
  (kit) => ferry(kit, 'soyuz', SOYUZ),
];
