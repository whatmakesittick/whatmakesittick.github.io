import { FULL_TURN } from '@core/math';
import type { ScenePoint } from '../../model/frame';
import { toScene } from '../../model/frame';
import { MODULES, RUSSIAN_WINGS } from '../../model/layout';
import { LOOKS } from '../finishes';
import type { Look } from '../geometry/bin';
import { pose } from '../geometry/bin';
import { onDrum, wrappedLathe } from '../geometry/plates';
import type { Profile } from '../geometry/shapes';
import { sheetRows } from '../geometry/sheetRows';
import { between, lattice, offset, pick } from './fittings';
import {
  button,
  inPlace,
  lid,
  moved,
  placeLength,
  railAround,
  ring,
  THIN_CABLE_SIDES,
} from './moduleKit';
import type { Kit, KitBuilder } from './moduleKit';
import { TONES } from './moduleLooks';
import { QUILT_TILE } from './moduleSkins';

const CELL_TILE = 1.7;

function hull(kit: Kit, look: Look, profile: Profile): Profile {
  const geometry = wrappedLathe(profile, kit.rich ? 40 : 16, QUILT_TILE);
  kit.bins.patch.add(geometry, look, { uvOffset: [kit.random(), kit.random()] });
  geometry.dispose();
  for (const [along, radius] of [profile[0], profile[profile.length - 1]])
    lid(kit.bins.metal, TONES.adapter, radius, along, kit.rich ? 20 : 10);
  return profile;
}

const BELT_WIDTH = 0.07;

function belt(kit: Kit, radius: number, along: number, look: Look = TONES.strap): void {
  ring(
    kit.bins.metal,
    look,
    { from: along - BELT_WIDTH / 2, to: along + BELT_WIDTH / 2, radius: radius + 0.025 },
    kit.rich ? 40 : 16,
    true,
  );
}

const PANEL_DEPTH = 0.03;

function whiteShell(
  kit: Kit,
  radius: number,
  from: number,
  to: number,
  start: number,
  arc: number,
  panels: number,
): void {
  const { metal, fine } = kit.bins;
  const step = arc / panels;
  for (let i = 0; i < panels; i += 1) {
    const begin = start + i * step + 0.02;
    metal.revolve(
      TONES.hullWhite,
      [0, 0, 0],
      [0, 1, 0],
      [
        [from, radius - 0.12],
        [from + 0.02, radius],
        [to - 0.02, radius],
        [to, radius - 0.12],
      ],
      kit.rich ? 6 : 3,
      {
        start: Math.PI / 2 - begin - step + 0.04,
        arc: step - 0.04,
        shade: between(kit.random, 0.86, 1),
      },
    );
    metal.revolve(
      TONES.hullGrey,
      [0, 0, 0],
      [0, 1, 0],
      [
        [to, radius - PANEL_DEPTH],
        [from, radius - PANEL_DEPTH],
      ],
      kit.rich ? 6 : 3,
      { start: Math.PI / 2 - begin - step + 0.04, arc: step - 0.04 },
    );
    if (!kit.rich) continue;
    for (const along of [from + 0.25, to - 0.25])
      fine.box(
        LOOKS.darkMetal,
        onDrum(radius + 0.01, begin + step * 0.5, along),
        [0.04, 0.06, 0.3],
        {
          turn: [0, -(begin + step * 0.5), 0],
        },
      );
  }
}

function radiusOn(profile: Profile, along: number): number {
  const next = profile.findIndex(([at]) => at >= along);
  if (next <= 0) return profile[Math.max(0, next)][1];
  const [a0, r0] = profile[next - 1];
  const [a1, r1] = profile[next];
  return r0 + ((r1 - r0) * (along - a0)) / Math.max(1e-6, a1 - a0);
}

const GRAB = { lift: 0.1, bar: 0.02 } as const;

function grab({ bins }: Kit, from: ScenePoint, to: ScenePoint, angle: number): void {
  const out: ScenePoint = [Math.cos(angle) * GRAB.lift, 0, Math.sin(angle) * GRAB.lift];
  const a = offset(from, out);
  const b = offset(to, out);
  const look = TONES.grab;
  bins.fine.strut(look, a, b, GRAB.bar, { sides: 4 });
  bins.fine.strut(look, from, a, GRAB.bar, { sides: 4 }).strut(look, to, b, GRAB.bar, { sides: 4 });
}

function blanket(
  kit: Kit,
  profile: Profile,
  from: number,
  to: number,
  start: number,
  arc: number,
  look: Look,
): void {
  const rows: Profile = Array.from({ length: 5 }, (_, i) => {
    const along = from + ((to - from) * i) / 4;
    const edge = i === 0 || i === 4 ? 0 : 0.05;
    return [along, radiusOn(profile, along) + edge] as const;
  });
  kit.bins.patch.revolve(look, [0, 0, 0], [0, 1, 0], rows, kit.rich ? 8 : 3, {
    start,
    arc,
    uv: [0.35, 0.3],
    uvOffset: [kit.random(), kit.random()],
  });
}

function clothClutter(kit: Kit, profile: Profile, from: number, to: number, count: number): void {
  const { random, bins } = kit;
  for (let i = 0; i < count; i += 1) {
    const angle = random() * FULL_TURN;
    const along = between(random, from, to);
    const radius = radiusOn(profile, along);
    const kind = random();
    const turn: ScenePoint = [0, -angle, 0];
    if (kind < 0.36) {
      const look = pick(random, [
        LOOKS.warmWhite,
        LOOKS.greyPaint,
        LOOKS.darkMetal,
        TONES.adapter,
        LOOKS.ivory,
        TONES.adapter,
        LOOKS.greyPaint,
        TONES.rust,
      ]);
      bins.fine.box(
        look,
        onDrum(radius + 0.07, angle, along),
        [0.2, between(random, 0.12, 0.5), between(random, 0.12, 0.42)],
        { turn, shade: between(random, 0.7, 1) },
      );
    } else if (kind < 0.6) {
      const half = between(random, 0.25, 0.5) / radius;
      grab(kit, onDrum(radius, angle - half, along), onDrum(radius, angle + half, along), angle);
    } else if (kind < 0.76) {
      const end = Math.min(to, along + between(random, 0.6, 1.3));
      grab(kit, onDrum(radius, angle, along), onDrum(radiusOn(profile, end), angle, end), angle);
    } else if (kind < 0.96) {
      const drift = between(random, -0.5, 0.5);
      const reach = between(random, 0.6, 1.6);
      bins.fine.cable(
        random() < 0.6 ? LOOKS.cable : TONES.adapter,
        [
          onDrum(radius + 0.02, angle, along),
          onDrum(radius + 0.14, angle + drift * 0.6, along + reach * 0.5),
          onDrum(
            radiusOn(profile, Math.min(to, along + reach)) + 0.02,
            angle + drift,
            Math.min(to, along + reach),
          ),
        ],
        between(random, 0.018, 0.032),
        THIN_CABLE_SIDES,
      );
    } else {
      bins.fine.strut(
        LOOKS.aluminium,
        onDrum(radius, angle, along),
        onDrum(radius + 0.5, angle, along),
        0.02,
        { sides: 4 },
      );
      bins.fine.strut(
        LOOKS.warmWhite,
        onDrum(radius + 0.48, angle, along),
        onDrum(radius + 0.58, angle, along),
        0.14,
        { sides: 8, endRadius: 0.05, capped: true },
      );
    }
  }
}

function port(kit: Kit, at: ScenePoint, out: ScenePoint, size: number, face: Look): void {
  const tip: ScenePoint = [at[0] + out[0], at[1] + out[1], at[2] + out[2]];
  const sides = kit.rich ? 26 : 12;
  const { metal } = kit.bins;
  metal.revolve(
    LOOKS.greyPaint,
    at,
    tip,
    [
      [-0.4, size],
      [0.1, size],
      [0.12, size * 0.82],
    ],
    sides,
  );
  metal.revolve(
    TONES.recess,
    at,
    tip,
    [
      [0.115, size * 0.82],
      [0.04, size * 0.78],
    ],
    sides,
  );
  metal.revolve(
    face,
    at,
    tip,
    [
      [0.05, size * 0.78],
      [0.02, size * 0.3],
      [0.06, 0.05],
      [0.06, 0],
    ],
    sides,
  );
}

function portholes(kit: Kit, skin: Profile, spots: readonly (readonly [number, number])[]): void {
  for (const [along, angle] of spots) {
    const radius = radiusOn(skin, along);
    button(kit.bins.metal, TONES.ringGrey, radius, angle, along, 0.21, 0.06);
    button(kit.bins.metal, TONES.litGlass, radius, angle, along, 0.14, 0.075);
  }
}

const SEGMENTS = 4;

function solarWing(kit: Kit, root: number, tip: number, width: number): void {
  const { cells, cellBacks, metal } = kit.bins;
  const pitch = (tip - root) / SEGMENTS;
  for (const side of [-1, 1]) {
    for (let i = 0; i < SEGMENTS; i += 1) {
      const from = root + i * pitch + 0.03;
      const to = root + (i + 1) * pitch - 0.03;
      const short = i === 0 ? 0.62 : 1;
      const near = 0.1;
      const far = (width / 2) * short;
      for (const facing of [1, -1] as const) {
        const sheet = sheetRows({
          from,
          to,
          rows: kit.rich ? 5 : 2,
          left: side > 0 ? near : -far,
          right: side > 0 ? far : -near,
          facing,
          fold: 0,
          wander: 0.012,
          repeat: (to - from) / CELL_TILE,
          seed: i + 3 * side + 9,
        });
        if (facing > 0)
          cells.add(sheet, TONES.arrayBlue, {
            uv: [0.45, 1],
            shade: between(kit.random, 0.85, 1.1),
          });
        else cellBacks.add(sheet, TONES.arrayBack, { uv: [0.45, 1], shade: 0.8 });
        sheet.dispose();
      }
      metal.box(LOOKS.aluminium, [from, 0, (side * (near + far)) / 2], [0.04, 0.05, far - near]);
      metal.box(LOOKS.aluminium, [to, 0, (side * (near + far)) / 2], [0.04, 0.05, far - near]);
      metal.box(LOOKS.aluminium, [(from + to) / 2, 0, side * far], [to - from, 0.045, 0.045]);
    }
  }
  metal.strut(TONES.spar, [root - 1, 0, 0], [tip, 0, 0], 0.085, { sides: 8 });
  metal.box(TONES.spar, [(root + tip) / 2, 0.03, 0], [tip - root, 0.05, 0.16]);
  metal
    .strut(LOOKS.aluminium, [tip, 0, 0], [tip + 0.35, 0.05, 0.4], 0.03)
    .strut(LOOKS.aluminium, [tip, 0, 0], [tip + 0.35, 0.05, -0.4], 0.03);
}

function wingPair(
  kit: Kit,
  id: keyof typeof RUSSIAN_WINGS,
  hullRadius: number,
  turn: number,
): void {
  const { x, z, span, width } = RUSSIAN_WINGS[id];
  const [sx, sy] = toScene([x, 0, z]);
  for (const side of [-1, 1]) {
    const place = pose([sx, sy, 0], [0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0]).multiply(
      pose([0, 0, 0], [side * turn, 0, 0]),
    );
    solarWing(moved(kit, place), hullRadius + 0.95, span / 2, width);
  }
}

function zarya(kit: Kit): void {
  const place = inPlace(kit, MODULES.zarya);
  const length = placeLength(MODULES.zarya);
  const skin = hull(place, TONES.paleCloth, [
    [0, 0.8],
    [0.3, 1.12],
    [1, 1.42],
    [2.6, 1.42],
    [3.1, 1.5],
    [3.5, 1.72],
    [length - 2, 1.76],
    [length - 1.5, 1.42],
    [length - 0.4, 1.1],
    [length, 0.85],
  ]);
  const { patch } = place.bins;
  for (const along of [1, 2.6, 3.5, 6.2, 8.6, length - 2])
    belt(place, along < 3 ? 1.42 : 1.76, along, along % 2 ? TONES.adapter : TONES.strap);
  for (let i = 0; i < 6; i += 1) {
    const angle = ((i + 0.5) / 6) * FULL_TURN;
    for (const [from, to] of [
      [3.9, 6.6],
      [7, length - 2.3],
    ])
      patch.strut(TONES.greenCloth, onDrum(1.74, angle, from), onDrum(1.74, angle, to), 0.27, {
        sides: kit.rich ? 14 : 7,
        capped: true,
        uv: [0.6, 0.8],
      });
  }
  whiteShell(place, 2.02, 3.8, length - 2.2, -0.62, 1.24, 3);
  whiteShell(place, 2.02, 3.8, length - 2.2, Math.PI - 0.62, 1.24, 3);
  clothClutter(place, skin, 0.6, 3, kit.rich ? 32 : 4);
  clothClutter(place, skin, 3.6, length - 1.6, kit.rich ? 43 : 5);
  const [, y] = toScene(MODULES.zarya.from);
  const [rx] = toScene(MODULES.rassvet.from);
  kit.bins.metal.strut(
    LOOKS.greyPaint,
    [rx, y - 1.2, 0],
    [rx, toScene(MODULES.rassvet.from)[1], 0],
    0.8,
    { sides: 20 },
  );
  blanket(place, skin, 1.1, 2.5, 0.4, 1.5, TONES.darkCloth);
  blanket(place, skin, length - 1.9, length - 0.7, 2.4, 1.2, TONES.darkCloth);
  for (const side of [1, -1]) foldedArray(place, side);
}

const FOLDS = 4;

function foldedArray(kit: Kit, side: number): void {
  const { metal, cellBacks } = kit.bins;
  const along = 7.4;
  const swing = 0.62;
  const root = 1.9;
  const pitch = 0.66;
  const tall = 1.25;
  metal.strut(LOOKS.aluminium, [0, along, side * 1.6], [0, along, side * (root + 0.2)], 0.12, {
    sides: 8,
  });
  for (let i = 0; i < FOLDS * 2; i += 1) {
    const at = (k: number): readonly [number, number] => [
      along + (k % 2 === 0 ? -swing : swing),
      side * (root + 0.2 + k * pitch * 0.55),
    ];
    const [y0, z0] = at(i);
    const [y1, z1] = at(i + 1);
    const lean = Math.atan2(z1 - z0, y1 - y0);
    cellBacks.box(
      TONES.folded,
      [0, (y0 + y1) / 2, (z0 + z1) / 2],
      [tall * 2, Math.hypot(y1 - y0, z1 - z0), 0.03],
      { turn: [lean, 0, 0], shade: i % 2 ? 0.55 : 0.75, uv: [0.8, 0.8] },
    );
    for (const x of [-tall, tall])
      metal.strut(LOOKS.machined, [x, y0, z0], [x, y1, z1], 0.035, { sides: 4 });
  }
}

function zvezda(kit: Kit): void {
  const place = inPlace(kit, MODULES.zvezda);
  const length = placeLength(MODULES.zvezda);
  const skin = hull(place, TONES.beigeCloth, [
    [0, 0.8],
    [0.35, 1.05],
    [0.9, 1.32],
    [1.9, 1.42],
    [2.7, 1.3],
    [3, 1.46],
    [6.2, 1.46],
    [6.9, 2.02],
    [7.1, 2.08],
    [length - 1.5, 2.08],
    [length - 1.3, 2.02],
    [length - 0.15, 2],
    [length, 1.7],
    [length + 0.01, 0.8],
  ]);
  const { metal, patch } = place.bins;
  for (const along of [2.7, 4.4, 6.2]) belt(place, 1.46, along, TONES.adapter);
  for (const along of [7.1, 8.7, 10.2, length - 1.5]) belt(place, 2.08, along);
  whiteShell(place, 1.78, 3.2, 6, -1.1, 2.2, 4);
  whiteShell(place, 1.78, 3.2, 6, Math.PI - 1.1, 2.2, 4);
  whiteShell(place, 2.2, length - 1.4, length - 0.2, 0.4, FULL_TURN - 0.8, 9);
  clothClutter(place, skin, 0.6, 6.4, kit.rich ? 37 : 4);
  clothClutter(place, skin, 7.1, length - 1.5, kit.rich ? 72 : 7);
  for (const angle of [0.9, 2.4, 3.9, 5.2])
    patch.box(
      TONES.greenCloth,
      onDrum(2.2, angle, between(kit.random, 7.8, 9.6)),
      [0.4, 1.1, 0.8],
      { turn: [0, -angle, 0], uv: [0.5, 0.5], soft: 0.1 },
    );
  for (const side of [-1, 1]) {
    metal.strut(
      TONES.recess,
      onDrum(1.72, (side * Math.PI) / 2, length - 0.1),
      onDrum(1.72, (side * Math.PI) / 2, length + 0.4),
      0.2,
      { sides: 14, endRadius: 0.3, capped: true },
    );
    metal.strut(
      LOOKS.aluminium,
      onDrum(2.05, side * 1.2, length - 2.2),
      onDrum(3.5, side * 1.2, length - 1.6),
      0.05,
    );
    metal.strut(
      LOOKS.warmWhite,
      onDrum(3.5, side * 1.2, length - 1.7),
      onDrum(3.62, side * 1.2, length - 1.6),
      0.42,
      { sides: 18, capped: true, endRadius: 0.2 },
    );
  }
  blanket(place, skin, 1.1, 1.8, 0.2, 0.9, TONES.darkCloth);
  blanket(place, skin, 6.95, 8.3, 3.6, 0.8, TONES.darkCloth);
  blanket(place, skin, 9, 10.1, 0.9, 0.6, TONES.greenCloth);
  wingPair(kit, 'zvezda', MODULES.zvezda.diameter / 2, 0.5);
  portholes(place, skin, [
    [3.7, 1.35],
    [4.6, 1.35],
    [5.5, 1.35],
    [3.7, 4.93],
    [4.6, 4.93],
    [7.9, 1.75],
    [7.9, 4.53],
  ]);
}

function rassvet(kit: Kit): void {
  const place = inPlace(kit, MODULES.rassvet);
  const length = placeLength(MODULES.rassvet);
  const radius = MODULES.rassvet.diameter / 2;
  const skin = hull(place, TONES.paleCloth, [
    [0, 0.75],
    [0.35, radius * 0.92],
    [0.8, radius],
    [length - 1.2, radius],
    [length - 0.5, radius * 0.86],
    [length, 0.72],
  ]);
  for (const along of [0.8, 2.5, 4.2]) belt(place, radius, along, TONES.adapter);
  clothClutter(place, skin, 0.5, length - 0.6, kit.rich ? 40 : 5);
  place.bins.patch.box(TONES.greenCloth, [radius + 0.35, 2.4, 0], [0.7, 1.9, 1.3], {
    soft: 0.12,
    uv: [0.5, 0.5],
  });
  place.bins.metal.box(TONES.adapter, [-radius - 0.2, 1.9, 0.3], [0.5, 1.6, 0.9], { shade: 1.4 });
  ring(
    place.bins.metal,
    LOOKS.greyPaint,
    { from: length - 0.15, to: length + 0.02, radius: 0.8 },
    24,
    true,
  );
}

function poisk(kit: Kit): void {
  const place = inPlace(kit, MODULES.poisk);
  const length = placeLength(MODULES.poisk);
  const radius = MODULES.poisk.diameter / 2;
  const skin = hull(place, TONES.beigeCloth, [
    [-0.1, 0.8],
    [0.3, 0.95],
    [0.9, radius],
    [length - 1.4, radius],
    [length - 0.5, 1],
    [length, 0.74],
  ]);
  for (const along of [0.9, 2.2, 3.4]) belt(place, radius, along);
  clothClutter(place, skin, 0.5, length - 0.7, kit.rich ? 37 : 4);
  for (const angle of [Math.PI / 2, -Math.PI / 2])
    port(place, onDrum(radius - 0.02, angle, 2), onDrum(1, angle, 0), 0.52, LOOKS.warmWhite);
  ring(
    place.bins.metal,
    LOOKS.greyPaint,
    { from: length - 0.12, to: length + 0.02, radius: 0.8 },
    24,
    true,
  );
}

function nauka(kit: Kit): void {
  const place = inPlace(kit, MODULES.nauka);
  const length = placeLength(MODULES.nauka);
  const radius = MODULES.nauka.diameter / 2;
  const skin = hull(place, TONES.goldCloth, [
    [-0.2, 0.8],
    [0.3, 1.05],
    [0.7, 1.42],
    [2.2, 1.44],
    [2.9, radius - 0.02],
    [8.6, radius],
    [9.4, radius * 0.86],
    [10.4, 1.5],
    [11.2, 1.34],
    [12.2, 1.36],
    [12.8, 1.1],
    [length, 0.8],
  ]);
  for (const along of [2.9, 4.4, 6.6, 8.6])
    belt(place, radius, along, along > 5 ? TONES.adapter : TONES.strap);
  belt(place, 1.5, 10.4);
  whiteShell(place, radius + 0.13, 4.6, 7.6, -0.95, 1.9, 3);
  whiteShell(place, radius + 0.13, 4.6, 7.6, Math.PI - 0.95, 1.9, 3);
  clothClutter(place, skin, 2.8, 8.8, kit.rich ? 72 : 7);
  clothClutter(place, skin, 0.7, 2.4, kit.rich ? 14 : 2);
  clothClutter(place, skin, 10.2, length - 0.6, kit.rich ? 21 : 2);
  port(place, [1.3, 11.7, 0], [1, 0, 0], 0.72, TONES.rust);
  const { metal, patch } = place.bins;
  for (let i = 0; i < 6; i += 1) {
    const angle = ((i + 0.35) / 6) * FULL_TURN;
    patch.strut(TONES.goldCloth, onDrum(1.72, angle, 9), onDrum(1.42, angle, 10.8), 0.3, {
      sides: 10,
      capped: true,
      uv: [0.5, 0.5],
    });
  }
  const arm: readonly ScenePoint[] = [
    [0.6, 9.8, 1.9],
    [0.9, 5.4, 3],
    [1.5, 9.2, 3.5],
  ];
  metal
    .strut(TONES.armWhite, arm[0], arm[1], 0.15, { sides: 10 })
    .strut(TONES.armWhite, arm[1], arm[2], 0.14, { sides: 10 });
  arm.forEach(([x, y, z]) =>
    metal.strut(LOOKS.warmWhite, [x - 0.3, y, z], [x + 0.3, y, z], 0.24, {
      sides: 12,
      capped: true,
    }),
  );
  blanket(place, skin, 3.1, 4.3, 4.1, 0.8, TONES.greenCloth);
  blanket(place, skin, 7.8, 9, 1.1, 0.7, TONES.darkCloth);
  wingPair(kit, 'nauka', radius, 0.18);
}

function prichal(kit: Kit): void {
  const place = inPlace(kit, MODULES.prichal);
  const length = placeLength(MODULES.prichal);
  const radius = MODULES.prichal.diameter / 2;
  const middle = length * 0.5;
  const steps = 12;
  const ball: [number, number][] = [
    [0, 0.8],
    [middle - radius * 0.9, 0.84],
  ];
  for (let i = 1; i < steps; i += 1) {
    const angle = Math.PI * (i / steps - 0.5);
    const r = radius * Math.cos(angle);
    if (r > 0.84) ball.push([middle + radius * Math.sin(angle), r]);
  }
  ball.push([middle + radius * 0.9, 0.84], [length, 0.8]);
  hull(place, TONES.paleCloth, ball);
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * FULL_TURN;
    port(place, onDrum(radius - 0.02, angle, middle), onDrum(1, angle, 0), 0.82, LOOKS.warmWhite);
  }
  ring(place.bins.metal, TONES.adapter, { from: 0, to: 0.3, radius: 0.9 }, 24, true);
  ring(
    place.bins.metal,
    LOOKS.greyPaint,
    { from: length - 0.2, to: length, radius: 0.88 },
    24,
    true,
  );
  if (!kit.rich) return;
  for (let i = 0; i < 26; i += 1) {
    const angle = kit.random() * FULL_TURN;
    const lift = (kit.random() < 0.5 ? -1 : 1) * between(kit.random, 0.75, 1.15);
    const r = Math.sqrt(radius * radius - lift * lift);
    if (i % 2) railAround(place, r, angle, middle + lift, 0.6);
    else
      place.bins.fine.box(
        pick(kit.random, [LOOKS.warmWhite, TONES.adapter, TONES.rust]),
        onDrum(r + 0.05, angle, middle + lift),
        [0.2, 0.25, 0.3],
        { turn: [0, -angle, 0] },
      );
  }
}

function mastDishes(kit: Kit): void {
  const [x, y] = toScene(MODULES.zvezda.to);
  const { metal } = kit.bins;
  lattice(
    metal,
    LOOKS.aluminium,
    [
      [x + 3.2, y + 2, 0.5],
      [x + 1.6, y + 3.6, 0.5],
      [x + 1.6, y + 3.6, -0.5],
      [x + 3.2, y + 2, -0.5],
    ],
    3,
    0.03,
    true,
  );
  metal.box(LOOKS.greyPaint, [x + 1.5, y + 3.75, 0], [0.7, 0.35, 1.4]);
}

export const RUSSIAN_MODULES: readonly KitBuilder[] = [
  zarya,
  zvezda,
  rassvet,
  poisk,
  nauka,
  prichal,
  mastDishes,
];
