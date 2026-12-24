import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
} from 'three';
import type { Box3, BufferGeometry, Mesh } from 'three';
import { clamp, easeInOutCubic, lerp, smoothstep } from '@core/math';
import type { MaterialFinish, MaterialLibrary, PartGroup } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { PACKING_IDS } from '../ids';
import type {
  AnchorId,
  AreaShape,
  AssemblyState,
  CameraView,
  PartId,
  Point,
  RegionId,
  Star,
} from '../ids';
import { heightAt } from '../model/flight';
import {
  FUSE_PATH,
  INNER,
  OUTER,
  REAL_SIZE,
  SHEET,
  SHELL,
  SHELL_INSIDE,
  SHELL_ON_STAND,
  STAR_CUT_SCALE,
  TUBE,
  WATER,
  pairPlace,
  starPlace,
} from '../model/geometry';
import { isFlat, starList } from '../model/packing';
import { REVEAL } from '../model/phases';
import { regionSpec } from '../model/regions';
import { setOf } from '../model/shots';
import { CHANGE_SHARE, starPosition } from '../model/starMotion';
import { NIGHT, STAR_COLORS } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';

type Context = MeshContext<PartGroup<PartId>>;

const TONES = {
  paper: '#b98f5c',
  charge: '#4a4038',
  metal: '#6f6a64',
  water: '#12161f',
  plainStar: '#8d857b',
  gas: '#e08a4a',
} as const;

const COARSE = 24;
const GAS_OPACITY = 0.5;
const STAR_IN_SKY_M = 2.4;
const STAR_IN_RIDE_M = OUTER.size * REAL_SIZE;
const FLASH_RADIUS_M = 18;
const SPARK_RADIUS_M = 1.2;
const TABLE_RADIUS = 600;
const RAFT_M: Point = [12, 1, 12];
const CHARGE_RADIUS = OUTER.orbit - OUTER.size / 2;
const QUARTER_TURN = Math.PI / 2;
const TURN_SECONDS = 0.9;
const LEFT_LIMB: Point = [-SHELL.radius, 0, 0];
const SHOWS_SHELL: readonly CameraView[] = ['bench', 'tube', 'ride', 'pair'];
const LAST_LIGHT_SHARE = 0.25;

function part(
  context: Context,
  group: PartGroup<PartId>,
  geometry: BufferGeometry,
  finish: MaterialFinish,
): Mesh {
  return finishMesh(context, geometry, group, { side: DoubleSide, roughness: 0.9, ...finish });
}

function farHalf(radius: number): SphereGeometry {
  return new SphereGeometry(radius, COARSE, COARSE, Math.PI, Math.PI);
}

function nearHalf(radius: number): SphereGeometry {
  return new SphereGeometry(radius, COARSE, COARSE, 0, Math.PI);
}

function starCloud(context: Context): InstancedMesh {
  const capacity = Math.max(...PACKING_IDS.map((packing) => starList(packing).length));
  const material = context.tracker.track(new MeshBasicMaterial());
  context.materials.register('stars', material);
  const geometry = context.tracker.track(new BoxGeometry(1, 1, 1));
  const cloud = context.tracker.track(new InstancedMesh(geometry, material, capacity));
  cloud.frustumCulled = false;
  return cloud;
}

interface ShellParts {
  root: Group;
  lid: Mesh;
  sheet: Mesh;
  stars: InstancedMesh;
  ember: Object3D;
}

function buildShell(context: Context, root: Group): ShellParts {
  const lid = part(context, 'shell', nearHalf(SHELL.radius), { color: TONES.paper });
  const sheet = part(context, 'sheet', new CircleGeometry(SHEET.radius, COARSE), {
    color: TONES.paper,
  });
  const fuseLength = FUSE_PATH.top - FUSE_PATH.bottom;
  const fuse = part(
    context,
    'fuse',
    new CylinderGeometry(FUSE_PATH.width / 2, FUSE_PATH.width / 2, fuseLength, COARSE),
    { color: TONES.metal },
  );
  fuse.position.y = (FUSE_PATH.top + FUSE_PATH.bottom) / 2;
  const ember = part(context, 'ember', new SphereGeometry(FUSE_PATH.width / 2, COARSE, COARSE), {
    color: NIGHT.trail,
    emissive: NIGHT.trail,
  });
  const stars = starCloud(context);
  root.add(
    part(context, 'casing', farHalf(SHELL.radius), { color: TONES.paper }),
    part(context, 'casing', farHalf(SHELL_INSIDE), { color: TONES.paper }),
    part(context, 'burstCharge', farHalf(CHARGE_RADIUS), { color: TONES.charge }),
    lid,
    sheet,
    fuse,
    ember,
    stars,
  );
  return { root, lid, sheet, stars, ember };
}

function buildTube(context: Context, root: Group): Mesh {
  const outside = TUBE.bore / 2 + TUBE.wall;
  const wall = part(
    context,
    'tube',
    new CylinderGeometry(outside, outside, TUBE.length, COARSE, 1, true, QUARTER_TURN, Math.PI),
    { color: TONES.metal },
  );
  wall.position.y = TUBE.length / 2;
  const gas = part(context, 'gas', new CylinderGeometry(TUBE.bore / 2, TUBE.bore / 2, 1, COARSE), {
    color: TONES.gas,
    transparent: true,
    opacity: GAS_OPACITY,
  });
  const base = part(context, 'liftCharge', new CylinderGeometry(SHELL.radius, SHELL.radius, 1), {
    color: TONES.charge,
  });
  base.scale.y = TUBE.wall;
  root.add(wall, base, gas);
  return gas;
}

interface SkyParts {
  stars: InstancedMesh;
  flash: Mesh;
  spark: Mesh;
}

function buildSky(context: Context, root: Group): SkyParts {
  const water = part(context, 'backdrop', new CircleGeometry(WATER.radius, COARSE), {
    color: TONES.water,
  });
  water.rotation.x = -QUARTER_TURN;
  const raft = part(context, 'backdrop', new BoxGeometry(...RAFT_M), { color: TONES.metal });
  const flash = part(context, 'backdrop', new SphereGeometry(FLASH_RADIUS_M, COARSE, COARSE), {
    color: NIGHT.flash,
    transparent: true,
    opacity: GAS_OPACITY,
  });
  const spark = part(context, 'trail', new SphereGeometry(SPARK_RADIUS_M, COARSE, COARSE), {
    color: NIGHT.trail,
    emissive: NIGHT.trail,
  });
  const stars = starCloud(context);
  root.add(water, raft, flash, spark, stars);
  return { stars, flash, spark };
}

function buildStar(context: Context, root: Group): Mesh {
  const radius = OUTER.size / 2;
  const { first, second } = STAR_COLORS.ball;
  const outside = part(context, 'firstColour', farHalf(radius), { color: first });
  root.add(
    outside,
    part(context, 'secondColour', farHalf(radius * (1 - CHANGE_SHARE)), { color: second }),
  );
  root.scale.setScalar(STAR_CUT_SCALE);
  return outside;
}

function plus([x, y, z]: Point, [byX, byY, byZ]: Point): Point {
  return [x + byX, y + byY, z + byZ];
}

function turned([x, y, z]: Point, turn: number): Point {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return [x * cos + z * sin, y, z * cos - x * sin];
}

class PlaceholderAssembly implements Assembly {
  readonly root = new Group();
  private readonly tracker = new ResourceTracker();
  private readonly table: Mesh;
  private readonly tubeSet = namedGroup('tube', this.root);
  private readonly skySet = namedGroup('sky', this.root);
  private readonly shell: ShellParts;
  private readonly gas: Mesh;
  private readonly sky: SkyParts;
  private readonly starSet = namedGroup('star', this.root);
  private readonly starLayer: Mesh;
  private readonly anchors: Readonly<Record<AnchorId, Object3D>>;
  private readonly labels: ReadonlyMap<PartId, Object3D>;
  private readonly instance = new Object3D();
  private readonly tint = new Color();
  private readonly secondTint = new Color();
  private readonly still: boolean;
  private state: AssemblyState;
  private view: CameraView = 'bench';
  private shape: AreaShape = 'tall';
  private turnShare = 0;

  constructor({ materials, stillness }: AssemblyResources, state: AssemblyState) {
    const context: Context = {
      materials: materials as MaterialLibrary<PartGroup<PartId>>,
      tracker: this.tracker,
    };
    this.state = state;
    this.still = stillness ?? false;
    this.table = part(context, 'structure', new CircleGeometry(TABLE_RADIUS, COARSE), {
      color: TONES.metal,
    });
    this.table.rotation.x = -QUARTER_TURN;
    this.root.add(this.table);
    this.shell = buildShell(context, namedGroup('shell', this.root));
    this.gas = buildTube(context, this.tubeSet);
    this.sky = buildSky(context, this.skySet);
    this.starLayer = buildStar(context, this.starSet);
    this.anchors = {
      shell: anchorAt(this.root, 0, 0, 0),
      burst: anchorAt(this.root, 0, 0, 0),
      star: this.starSet,
    };
    this.labels = this.createLabels();
    this.turnShare = state.angle === 'side' ? 1 : 0;
    this.refresh();
  }

  setState(state: AssemblyState): void {
    this.state = state;
    if (this.still) this.turnShare = this.wantedTurn;
    this.refresh();
  }

  show(view: CameraView, shape: AreaShape): void {
    this.view = view;
    this.shape = shape;
    this.refresh();
  }

  setFlash(strength: number): void {
    this.sky.flash.scale.setScalar(Math.max(strength, Number.EPSILON));
    this.sky.flash.visible = strength > 0;
  }

  update(deltaSeconds: number): boolean {
    if (this.turnShare === this.wantedTurn) return false;
    const step = deltaSeconds / TURN_SECONDS;
    this.turnShare += clamp(this.wantedTurn - this.turnShare, -step, step);
    this.refresh();
    return this.turnShare !== this.wantedTurn;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.labels;
  }

  anchor(id: AnchorId): Object3D {
    return this.anchors[id];
  }

  region(id: RegionId): Box3 {
    return regionFromSpec(
      regionSpec(id, {
        shell: this.shellPlace(),
        burstHeight: heightAt(this.state.fuse),
        shape: this.shape,
      }),
    );
  }

  dispose(): void {
    this.tracker.dispose();
  }

  private get wantedTurn(): number {
    return this.state.angle === 'side' ? 1 : 0;
  }

  private get turn(): number {
    return easeInOutCubic(this.turnShare) * QUARTER_TURN;
  }

  private createLabels(): ReadonlyMap<PartId, Object3D> {
    const { root } = this.shell;
    const radius = OUTER.size / 2;
    return new Map<PartId, Object3D>([
      ['casing', anchorAt(root, ...LEFT_LIMB)],
      ['stars', anchorAt(this.root, 0, 0, 0)],
      ['innerStars', anchorAt(root, -INNER.orbit, 0, 0)],
      ['burstCharge', anchorAt(root, 0, CHARGE_RADIUS / 2, 0)],
      ['sheet', anchorAt(root, SHEET.radius / 2, 0, SHEET.thickness)],
      ['fuse', anchorAt(root, 0, FUSE_PATH.bottom / 2, FUSE_PATH.width / 2)],
      ['ember', this.shell.ember],
      ['shell', anchorAt(this.root, 0, 0, 0)],
      ['tube', anchorAt(this.tubeSet, TUBE.bore / 2, TUBE.length / 2, 0)],
      ['liftCharge', anchorAt(this.tubeSet, 0, TUBE.wall, SHELL.radius)],
      ['gas', anchorAt(this.tubeSet, 0, TUBE.wall, 0)],
      ['trail', anchorAt(this.root, 0, 0, 0)],
      ['firstColour', anchorAt(this.starSet, -radius * CHANGE_SHARE, 0, 0)],
      ['secondColour', anchorAt(this.starSet, 0, 0, 0)],
      ['burnFront', anchorAt(this.starSet, 0, radius, 0)],
    ]);
  }

  private shellPlace(): Point {
    const { shell } = this.state.reading;
    if (this.view === 'bench') return SHELL_ON_STAND;
    if (this.view === 'tube') return [0, TUBE.shellStart + shell.travel, 0];
    if (this.view === 'pair') return plus(this.burstPlace(), pairPlace(this.shape));
    return [0, shell.height, 0];
  }

  private burstPlace(): Point {
    return [0, heightAt(this.state.fuse), 0];
  }

  private refresh(): void {
    const set = setOf(this.view);
    this.table.visible = set === 'bench';
    this.tubeSet.visible = set === 'tube';
    this.skySet.visible = set === 'sky';
    this.refreshShell();
    this.refreshTube();
    this.refreshBurst();
    this.refreshStar();
  }

  private refreshShell(): void {
    const { root, lid, sheet, stars, ember } = this.shell;
    const { reading, view, packing, phase } = this.state;
    const shown = SHOWS_SHELL.includes(this.view);
    root.visible = shown && (this.view !== 'ride' || reading.shell.whole);
    root.position.set(...this.shellPlace());
    root.scale.setScalar(this.view === 'ride' ? REAL_SIZE : 1);
    root.rotation.y = this.view === 'pair' ? this.turn : 0;
    const revealed = this.still || smoothstep(phase, REVEAL.from, REVEAL.to) === 1;
    lid.visible = !view.cut || !revealed;
    sheet.visible = isFlat(packing);
    ember.visible = reading.shell.lit;
    ember.position.set(0, lerp(FUSE_PATH.bottom, FUSE_PATH.top, reading.shell.fuseShare), 0);
    this.drawStars(stars, (star) => (star.place[2] <= star.size / 2 ? star.place : null), {
      size: (star) => star.size,
      color: (star) => this.tint.set(view.tint ? STAR_COLORS[star.palette].first : TONES.plainStar),
    });
    this.anchors.shell.position.copy(root.position);
    this.labels.get('shell')?.position.copy(root.position);
  }

  private refreshTube(): void {
    const { travel, lit } = this.state.reading.shell;
    const depth = TUBE.shellStart - SHELL.radius + travel;
    this.gas.visible = lit;
    this.gas.scale.y = depth;
    this.gas.position.y = depth / 2;
  }

  private refreshBurst(): void {
    const { reading, packing, air } = this.state;
    const age = reading.burstAge;
    const { shellSpeed, height, changed } = reading.burst;
    const centre = this.burstPlace();
    const size = this.view === 'ride' ? STAR_IN_RIDE_M : STAR_IN_SKY_M;
    const placeOf = (star: Star): Point | null => {
      if (age === null || age > star.burn) return null;
      const place = plus(turned(starPosition(star, age, { shellSpeed, air }), this.turn), centre);
      return place[1] < WATER.level ? null : place;
    };
    this.drawStars(this.sky.stars, placeOf, {
      size: (star) => size * lerp(LAST_LIGHT_SHARE, 1, 1 - (age ?? 0) / star.burn),
      color: (star) => {
        const { first, second } = STAR_COLORS[star.palette];
        const later = (age ?? 0) > star.changeAt ? 1 : 0;
        return this.tint.set(first).lerp(this.secondTint.set(second), later);
      },
    });
    this.sky.flash.position.set(...centre);
    this.sky.spark.visible = reading.beat === 'climb' && this.view !== 'ride';
    this.sky.spark.position.set(0, reading.shell.height, 0);
    this.anchors.burst.position.set(0, height, 0);
    const [example] = starList(packing);
    const seen = placeOf(example) ?? centre;
    this.labels.get('trail')?.position.set(...seen);
    const onShell = SHOWS_SHELL.includes(this.view);
    const { root } = this.shell;
    const near = onShell ? root.localToWorld(this.instance.position.set(...example.place)) : null;
    this.labels.get('stars')?.position.set(...(near ? near.toArray() : seen));
    this.starLayer.visible = changed < 1;
  }

  private refreshStar(): void {
    this.starSet.visible = this.view === 'starPair';
    this.starSet.position.set(...plus(this.burstPlace(), starPlace(this.shape)));
  }

  private drawStars(
    cloud: InstancedMesh,
    placeOf: (star: Star) => Point | null,
    look: { size(star: Star): number; color(star: Star): Color },
  ): void {
    const stars = starList(this.state.packing);
    stars.forEach((star, index) => {
      const place = placeOf(star);
      this.instance.position.set(...(place ?? this.burstPlace()));
      this.instance.scale.setScalar(place ? look.size(star) : 0);
      this.instance.updateMatrix();
      cloud.setMatrixAt(index, this.instance.matrix);
      cloud.setColorAt(index, look.color(star));
    });
    cloud.count = stars.length;
    cloud.instanceMatrix.needsUpdate = true;
    if (cloud.instanceColor) cloud.instanceColor.needsUpdate = true;
  }
}

export function* composePlaceholder(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  yield;
  return new PlaceholderAssembly(resources, state);
}
