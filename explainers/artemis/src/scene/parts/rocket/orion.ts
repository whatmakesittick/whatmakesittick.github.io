import { DoubleSide } from 'three';
import type { BufferGeometry, Group, Mesh } from 'three';
import { smoothstep } from '@core/math';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { CABIN, MODULE, WINGS } from '../../../model/scale';
import { ROCKET } from '../../../theme';
import { CABIN_CUT } from '../../constants';
import { FINISHES } from '../../finishes';
import {
  band,
  checker,
  flag,
  paintedSheet,
  patch,
  streaks,
  wormAcross,
} from '../../geometry/paint';
import type { Sheet } from '../../geometry/paint';
import { around, box, joined, lathe, rod, tinted } from '../../geometry/solids';
import type { Profile } from '../../geometry/solids';
import { PAINT, burntLook } from '../../shaders/skin';
import type { Burn } from '../../shaders/skin';
import type { PartContext } from '../context';
import type { Skins } from '../skin';
import type { Piece } from './pieces';

const [LOW, HIGH] = MODULE.body;
const { bottomRadius, topRadius } = MODULE;

function paintModule(sheet: Sheet): void {
  const { bottom, top, round, context } = sheet;
  band(sheet, bottom, top, '#d5d3cd');
  streaks(sheet, [bottom, top], 120, ['#c9c6bd', '#e4e2dc', '#bdb9ae'], 41);
  band(sheet, 81.9, top, '#efeeea');
  band(sheet, 81.86, 81.94, '#6d6a64');
  band(sheet, 78.7, 78.78, '#7a766f');
  for (let panel = 0; panel < 8; panel += 1) {
    const x = (panel / 8 - 0.5) * round;
    patch(sheet, [x + round / 16, 80.4], [round / 8 - 0.22, 2.7], '#e8e6df');
    context.fillStyle = '#8f8b83';
    context.fillRect(x - 0.02, bottom, 0.04, top - bottom);
  }
  [-0.5, 0.5].forEach((half) => wormAcross(sheet, [half * round * 0.5 + 0.5, 82.55], 3.3));
}

function moduleDetails(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (geometry: BufferGeometry, color: string) => parts.push(tinted(geometry, color));
  add(
    lathe(
      [
        [LOW, bottomRadius],
        [LOW - 0.04, 0.95],
        [LOW - 0.02, 0.5],
      ],
      { inside: true },
    ),
    '#b98d4a',
  );
  for (let pod = 0; pod < 6; pod += 1) {
    const turn = (pod * Math.PI) / 3 + 0.26;
    const at = around(2.32, turn, 79.35);
    add(
      box([0, 0, 0], [0.62, 0.34, 0.3])
        .rotateY(turn)
        .translate(...at),
      '#c9c5bb',
    );
    [-0.2, 0, 0.2].forEach((aside) => {
      const away = around(2.62, turn + aside / 2.6, 79.35);
      add(rod(around(2.4, turn + aside / 2.6, 79.35), away, 0.05, 8, 0.1), '#403d3b');
    });
  }
  for (let jet = 0; jet < 8; jet += 1) {
    const turn = (jet * Math.PI) / 4 + (jet % 2 ? 0.16 : -0.16);
    add(
      rod(around(1.55, turn, LOW + 0.05), around(1.55, turn, LOW - 0.42), 0.09, 10, 0.17),
      '#4a4643',
    );
  }
  add(rod([0, 82.4, 2.42], [0, 82.4, 2.62], 0.2, 12), '#d8d4ca');
  add(box([1.5, 82.2, 1.98], [0.5, 0.9, 0.3]).rotateY(0), '#d9d6cd');
  return joined(parts);
}

function engineGeometry(): BufferGeometry {
  const [from, to] = MODULE.engine;
  const shape: Profile = [
    [from, 0.56],
    [from + 0.04, 0.56],
    [from + 0.42, 0.4],
    [from + 0.7, 0.2],
    [to, 0.12],
    [to + 0.3, 0.25],
  ];
  return joined([
    tinted(lathe(shape, { segments: 32 }), '#57524f'),
    tinted(
      lathe(
        shape.slice(0, 5).map(([s, r]) => [s, r - 0.02] as const),
        { segments: 32, inside: true },
      ),
      '#2b2624',
    ),
  ]);
}

const PANEL = { length: 2.0, width: 1.86, gap: 0.09 } as const;

function paintPanel(sheet: Sheet): void {
  const { context, round, bottom, top } = sheet;
  band(sheet, bottom, top, '#16244a');
  const columns = 15;
  const rows = 5;
  for (let column = 0; column < columns; column += 1)
    for (let row = 0; row < rows; row += 1) {
      const shade = (column * 7 + row * 13) % 5;
      context.fillStyle = ['#1a2c5c', '#1d3166', '#182850', '#203670', '#1b2d5f'][shade];
      const wide = round / columns;
      const tall = (top - bottom) / rows;
      context.fillRect(
        -round / 2 + column * wide + wide * 0.05,
        bottom + row * tall + tall * 0.03,
        wide * 0.9,
        tall * 0.94,
      );
      context.fillStyle = 'rgba(205,190,150,.55)';
      context.fillRect(
        -round / 2 + (column + 0.5) * wide - wide * 0.012,
        bottom + row * tall,
        wide * 0.024,
        tall,
      );
    }
  context.fillStyle = ROCKET.wingEdge;
  context.fillRect(-round / 2, bottom, round, (top - bottom) * 0.022);
  context.fillRect(-round / 2, top - (top - bottom) * 0.022, round, (top - bottom) * 0.022);
  context.fillRect(-round / 2, bottom, round * 0.02, top - bottom);
  context.fillRect(round / 2 - round * 0.02, bottom, round * 0.02, top - bottom);
}

export interface Wings {
  show(open: number): void;
}

const WING_LAG = 0.16;
const STOWED = Math.PI / 2;
const FOLDED = Math.PI * 0.985;

function buildWings(context: PartContext, module: Piece): Wings {
  const { skins, group, pivot } = module;
  const { root, length, tipToTip, count, panels } = WINGS;
  const map = context.tracker.track(
    paintedSheet(
      { bottom: 0, top: 1, radius: 1 / (2 * Math.PI), width: 512, height: 512 },
      paintPanel,
    ),
  );
  const front = { ...FINISHES.wing, map, side: DoubleSide };
  const holder = namedGroup('wings', group);
  holder.position.y = root - pivot;
  const start = tipToTip / 2 - length;
  const step = (length - 0.7) / panels;
  const sheet = box([step / 2, 0, 0], [step - PANEL.gap, 0.045, PANEL.width]);
  const arm = joined([
    tinted(rod([-0.4, 0, 0], [0.7, 0, 0], 0.08, 8), '#b9b5ac'),
    tinted(rod([0.05, 0, 0], [0.7, 0, 0.7], 0.045, 6), '#b9b5ac'),
    tinted(rod([0.05, 0, 0], [0.7, 0, -0.7], 0.045, 6), '#b9b5ac'),
  ]);
  const wings = Array.from({ length: count }, (_, index) => {
    const turntable = namedGroup(`wing ${index}`, holder);
    turntable.rotation.y = ((index + 0.5) * Math.PI) / 2;
    const swing = namedGroup('swing', turntable);
    swing.position.x = start;
    swing.add(skins.mesh('wings', arm, FINISHES.parts, PAINT));
    let parent: Group = swing;
    const hinges = Array.from({ length: panels }, (__, order) => {
      const hinge = namedGroup(`panel ${order}`, parent);
      hinge.position.x = order === 0 ? 0.7 : step;
      hinge.add(skins.mesh('wings', sheet, front, PAINT));
      parent = hinge;
      return hinge;
    });
    return { swing, hinges };
  });
  context.anchors.set('wings', anchorAt(holder, tipToTip * 0.27, 0.05, -tipToTip * 0.27));
  return {
    show(open) {
      holder.visible = module.group.visible;
      wings.forEach(({ swing, hinges }, index) => {
        const from = index * WING_LAG;
        const share = (open - from) / (1 - WING_LAG * (count - 1));
        swing.rotation.z = STOWED * (1 - smoothstep(share, 0, 0.45));
        hinges.forEach((hinge, order) => {
          const fold = 1 - smoothstep(share, 0.4 + order * 0.12, 0.75 + order * 0.12);
          hinge.rotation.z = order === 0 ? 0 : (order % 2 ? 1 : -1) * FOLDED * fold;
        });
      });
    },
  };
}

export function buildModule(context: PartContext, piece: Piece): Wings {
  const { group, skins, pivot } = piece;
  const place = (geometry: BufferGeometry) => geometry.translate(0, -pivot, 0);
  const map = context.tracker.track(
    paintedSheet(
      { bottom: LOW, top: HIGH, radius: topRadius, width: 1024, height: 512 },
      paintModule,
    ),
  );
  const hull: Profile = [
    [LOW, bottomRadius],
    [81.7, bottomRadius],
    [81.95, topRadius + 0.06],
    [HIGH - 0.05, topRadius + 0.06],
    [HIGH, topRadius - 0.1],
    [HIGH, 0.2],
  ];
  group.add(
    skins.mesh(
      'module',
      place(lathe(hull, { map: MODULE.body })),
      { ...FINISHES.paint, map, metalness: 0.25, roughness: 0.4 },
      PAINT,
    ),
    skins.mesh('module', place(moduleDetails()), FINISHES.parts, PAINT),
    skins.mesh('module', place(engineGeometry()), FINISHES.nozzle, PAINT),
  );
  piece.anchor('module', 80.6, 0, topRadius);
  return buildWings(context, piece);
}

const CONE_SLOPE = (CABIN.bottomRadius - CABIN.topRadius) / (CABIN.span[1] - CABIN.span[0] - 0.55);

const CABIN_SKIN: Profile = [
  [CABIN.span[0] + 0.32, CABIN.bottomRadius - 0.02],
  [CABIN.span[0] + 0.55, CABIN.bottomRadius - 0.05],
  [CABIN.span[1] - 0.45, CABIN.bottomRadius - 0.05 - CONE_SLOPE * 2.4],
  [CABIN.span[1] - 0.35, CABIN.topRadius],
];

const SHIELD: Profile = [
  [CABIN.span[0] - 0.18, 0],
  [CABIN.span[0] - 0.16, 0.7],
  [CABIN.span[0] - 0.08, 1.4],
  [CABIN.span[0] + 0.06, 2.1],
  [CABIN.span[0] + 0.2, 2.42],
  [CABIN.span[0] + 0.34, 2.5],
  [CABIN.span[0] + 0.4, 2.48],
];

function paintTiles(sheet: Sheet): void {
  const { context, bottom, top, round } = sheet;
  band(sheet, bottom, top, '#a9b4bb');
  const rows = 17;
  const tall = (top - bottom) / rows;
  for (let row = 0; row < rows; row += 1) {
    const columns = 64;
    const wide = round / columns;
    for (let column = 0; column < columns; column += 1) {
      const mix = ((column * 37 + row * 91) % 11) / 11;
      context.fillStyle = `hsl(${196 + mix * 34} ${14 + mix * 14}% ${58 + ((column * 17 + row * 29) % 7) * 2.4}%)`;
      context.fillRect(
        -round / 2 + (column + (row % 2) / 2) * wide + 0.012,
        bottom + row * tall + 0.01,
        wide - 0.024,
        tall - 0.02,
      );
    }
  }
  const window = (x: number, y: number, wide: number, high: number) => {
    context.fillStyle = '#d7d9da';
    context.beginPath();
    context.roundRect(x - wide / 2 - 0.09, y - high / 2 - 0.09, wide + 0.18, high + 0.18, 0.2);
    context.fill();
    context.fillStyle = '#10151c';
    context.beginPath();
    context.roundRect(x - wide / 2, y - high / 2, wide, high, 0.14);
    context.fill();
  };
  window(-1.7, 85.15, 0.52, 0.62);
  window(1.7, 85.15, 0.52, 0.62);
  window(-0.62, 85.3, 0.5, 0.5);
  window(0.62, 85.3, 0.5, 0.5);
  window(round / 2 - 0.5, 85.1, 0.7, 0.5);
  flag(sheet, [-3.1, 84.7], 0.8);
  patch(sheet, [3.2, 84.7], [0.62, 0.62], '#24489a');
  [-0.4, 0.4].forEach((x) =>
    [84.1, 84.5].forEach((y) => {
      context.fillStyle = '#4b5157';
      context.beginPath();
      context.arc(x, y, 0.1, 0, 7);
      context.fill();
    }),
  );
}

export interface Cabin {
  readonly door: Mesh;
  readonly closed: Mesh;
  readonly shield: Mesh;
}

export interface CabinPlan {
  readonly group: Group;
  readonly skins: Skins;
  readonly cover: Piece;
  readonly burn: Burn;
}

export function buildCabin(context: PartContext, { group, skins, cover, burn }: CabinPlan): Cabin {
  const burnt = burntLook(PAINT, burn, CABIN.span[0]);
  const map = context.tracker.track(
    paintedSheet(
      {
        bottom: CABIN_SKIN[0][0],
        top: CABIN_SKIN[3][0],
        radius: CABIN.bottomRadius,
        width: 1024,
        height: 512,
      },
      paintTiles,
    ),
  );
  const finish = { ...FINISHES.tiles, map };
  const { from, to } = CABIN_CUT;
  const closed = skins.mesh(
    'cabin',
    lathe(CABIN_SKIN, { from: to, to: from + 2 * Math.PI, segments: 72 }),
    finish,
    burnt,
  );
  const door = skins.mesh('cabin', lathe(CABIN_SKIN, { from, to, segments: 72 }), finish, burnt);
  const shield = skins.mesh('heatShield', lathe(SHIELD, { segments: 72 }), FINISHES.shield, burnt);
  const top = CABIN.span[1];
  const roof = skins.mesh(
    'cabin',
    joined([
      tinted(
        lathe(
          [
            [top - 0.35, CABIN.topRadius],
            [top - 0.3, 0.5],
          ],
          { segments: 40 },
        ),
        '#5d6167',
      ),
      tinted(
        lathe(
          [
            [top - 0.32, 0.5],
            [top - 0.05, 0.48],
            [top - 0.02, 0.4],
            [top - 0.02, 0],
          ],
          { segments: 32 },
        ),
        '#8d9298',
      ),
    ]),
    FINISHES.parts,
    PAINT,
  );
  group.add(closed, door, shield, roof);
  const lid = cover.skins.mesh(
    'cabin',
    tinted(
      lathe(
        [
          [top - 0.4, CABIN.topRadius + 0.02],
          [top - 0.05, 0.94],
          [top + 0.03, 0.8],
          [top + 0.05, 0],
        ],
        { segments: 48 },
      ).translate(0, -cover.pivot, 0),
      '#aeb8be',
    ),
    { ...FINISHES.parts, metalness: 0.45, roughness: 0.4 },
    PAINT,
  );
  cover.group.add(lid);
  context.anchors.set('cabin', anchorAt(group, -0.9, 85, 1.5));
  context.anchors.set('heatShield', anchorAt(group, 1.2, CABIN.span[0] - 0.05, 0.6));
  return { door, closed, shield };
}

function paintCover(sheet: Sheet): void {
  const { bottom, top } = sheet;
  band(sheet, bottom, top, ROCKET.white);
  streaks(sheet, [bottom, top], 70, ['#e3e0d8', '#f7f5f1', '#d8d4ca'], 51);
  [-5.6, -2.6, 0.4, 3.4, 6.4].forEach((x) => patch(sheet, [x, 85.2], [0.62, 0.5], ROCKET.check));
  [-4.1, 1.9, 4.9].forEach((x) => checker(sheet, [x, 83.9], 0.6));
  band(sheet, 83.12, 83.2, '#6d6a64');
}

export function buildTower(context: PartContext, tower: Piece): void {
  const { group, skins, pivot } = tower;
  const place = (geometry: BufferGeometry) => geometry.translate(0, -pivot, 0);
  const shell: Profile = [
    [83.1, 2.62],
    [84, 2.55],
    [85, 2.36],
    [86, 2.05],
    [87, 1.62],
    [87.8, 1.18],
    [88.4, 0.84],
    [88.9, 0.62],
    [89.2, 0.52],
  ];
  const map = context.tracker.track(
    paintedSheet({ bottom: 83.1, top: 89.2, radius: 2.6, width: 1024, height: 512 }, paintCover),
  );
  group.add(skins.mesh('escapeTower', place(lathe(shell)), { ...FINISHES.paint, map }, PAINT));
  const parts: BufferGeometry[] = [];
  const add = (geometry: BufferGeometry, color: string) => parts.push(tinted(geometry, color));
  add(
    lathe(
      [
        [89.1, 0.52],
        [93.9, 0.46],
        [94, 0.5],
        [94.5, 0.5],
        [94.6, 0.45],
        [96.1, 0.45],
        [96.2, 0.5],
        [96.8, 0.5],
        [96.9, 0.42],
        [97.6, 0.3],
        [98.1, 0.12],
        [98.3, 0],
      ],
      { segments: 32 },
    ),
    ROCKET.white,
  );
  [90.1, 93.4, 95.4].forEach((at) =>
    add(
      lathe(
        [
          [at - 0.05, 0.505],
          [at, 0.52],
          [at + 0.05, 0.505],
        ],
        { segments: 32 },
      ),
      '#2a2a2d',
    ),
  );
  for (let jet = 0; jet < 4; jet += 1) {
    const turn = (jet * Math.PI) / 2 + Math.PI / 4;
    add(rod(around(0.4, turn, 93), around(0.95, turn, 92.1), 0.17, 12, 0.3), '#d5d1c7');
    add(
      rod(around(0.42, turn + 0.78, 95.9), around(0.66, turn + 0.78, 95.6), 0.08, 8, 0.13),
      '#5b5753',
    );
  }
  for (let jet = 0; jet < 8; jet += 1) {
    const turn = (jet * Math.PI) / 4;
    add(rod(around(0.45, turn, 96.5), around(0.58, turn, 96.5), 0.05, 8), '#2f2d2c');
  }
  group.add(skins.mesh('escapeTower', place(joined(parts)), FINISHES.parts, PAINT));
  tower.anchor('escapeTower', 95, 0.4, 0.2);
}

export interface Panels {
  show(spread: number, turn: number): void;
}

const THIRD = (2 * Math.PI) / 3;

export function buildPanels(piece: Piece): Panels {
  const { group, skins, pivot } = piece;
  const shape: Profile = [
    [77.9, 2.7],
    [78.1, 2.66],
    [83, 2.62],
    [83.12, 2.62],
  ];
  const outer = lathe(shape, { from: -THIRD / 2 + 0.006, to: THIRD / 2 - 0.006 }).translate(
    0,
    -pivot,
    0,
  );
  const finish = { color: ROCKET.white, roughness: 0.5, metalness: 0, side: DoubleSide };
  const holders = [0, 1, 2].map((index) => {
    const holder = namedGroup(`panel ${index}`, group);
    holder.rotation.y = index * THIRD + 0.35;
    const mesh = skins.mesh('module', outer, finish, PAINT);
    holder.add(mesh);
    return mesh;
  });
  return {
    show(spread, turn) {
      holders.forEach((mesh) => {
        mesh.position.z = spread;
        mesh.rotation.x = turn;
      });
    },
  };
}
