import { BufferAttribute, BufferGeometry, DoubleSide, Group } from 'three';
import type { Mesh, Object3D } from 'three';
import { box } from '@core/scene/geometry/box';
import type { MaterialFinish } from '@core/scene/materials';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { easeInOutCubic } from '@core/math';
import { PART_IDS } from '../ids';
import type { AssemblyState, PartId, Point, WaveKind } from '../ids';
import {
  ARGO_AT,
  BAY,
  BEHIND_GLASS_Z,
  BUOY_LONS_E,
  ISLANDS,
  REGION_BOXES,
  SATELLITE_Y,
  SCHOOL,
  SLAB,
  THERMOMETER_BOX,
  UPWELLING_X,
} from '../model/layout';
import {
  HALF_WIDTH,
  SAMPLE_COUNT,
  SAMPLE_LONS,
  TRUE_OCEAN_SCALE,
  TRUE_SKY_SCALE,
  altitudeToY,
  depthToY,
  flattenedScale,
  latToZ,
  levelToY,
  lonToX,
  sampleAt,
} from '../model/scale';
import { FLOAT_HOMES_E, leadPulse } from '../model/waves';
import { AIR, LAND, MARKERS, SEA } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';

type Extent = readonly [min: number, max: number];

const FLATTEN_SECONDS = 2.2;
const CORNERS = 2;
const COORDINATES = 3;
const LINE_M = 1.5;
const GLASS_LIFT = 0.02;
const SMALL = 0.12;
const SEE_THROUGH = { transparent: true, opacity: 0.55 } as const;

const LAYER_LABEL_E = 150;
const COLD_LABEL_E = 175;
const LINE_LABEL_E = 205;
const WIND_LONS_E = [170, 200, 230, 260] as const;
const LOOP_SINK_E = 262;
const STORM_LABEL_SHARE = 0.8;

interface Strip {
  readonly mesh: Mesh;
  write(topAt: (index: number) => number, bottomAt: (index: number) => number): void;
}

function stripGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(SAMPLE_COUNT * CORNERS * COORDINATES);
  const indices = SAMPLE_LONS.slice(1).flatMap((_, index) => {
    const at = index * CORNERS;
    return [at, at + 1, at + 2, at + 1, at + 3, at + 2];
  });
  geometry.setAttribute('position', new BufferAttribute(positions, COORDINATES));
  geometry.setIndex(indices);
  return geometry;
}

class PlaceholderAssembly implements Assembly {
  readonly root = new Group();
  private readonly ocean = namedGroup('ocean', this.root);
  private readonly sky = namedGroup('sky', this.root);
  private readonly tracker = new ResourceTracker();
  private readonly context: MeshContext;
  private readonly anchors = new Map<PartId, Object3D>();
  private readonly groups = new Map<PartId, Group>();
  private readonly layer: Strip;
  private readonly line: Strip;
  private readonly storms: Mesh;
  private readonly burst: Mesh;
  private readonly fish: Mesh;
  private readonly floats: readonly Mesh[];
  private readonly stillness: boolean;
  private flatten: number;
  private flattenGoal: number;

  constructor({ materials, stillness }: AssemblyResources, state: AssemblyState) {
    this.context = { materials, tracker: this.tracker };
    this.stillness = stillness;
    this.flattenGoal = Number(state.view.trueShape);
    this.flatten = this.flattenGoal;
    PART_IDS.forEach((id) => this.groups.set(id, namedGroup(id, this.homeOf(id))));
    this.layer = this.strip('warmLayer', { color: SEA.plainWarm, side: DoubleSide }, GLASS_LIFT);
    this.line = this.strip(
      'thermocline',
      { color: MARKERS.thermocline, side: DoubleSide },
      2 * GLASS_LIFT,
    );
    this.buildWater();
    this.buildLand();
    this.storms = this.block('stormClouds', AIR.cloudLit, [-3, 3], [1, 5], [-3, -0.5], true);
    this.burst = this.block('windBurst', AIR.westerly, [-1.5, 1.5], [0.35, 0.5], [-1, -0.6]);
    this.fish = this.block('anchoveta', MARKERS.fish, [-0.8, 0.8], [-0.15, 0.15], [0, 0.1]);
    this.floats = FLOAT_HOMES_E.map(() =>
      this.block('floats', MARKERS.float, [-SMALL, SMALL], [0, SMALL * 2], [-SMALL, SMALL]),
    );
    this.buildAir();
    this.buildKit();
    this.placeAnchors();
    this.setState(state);
    this.squash();
  }

  setState(state: AssemblyState): void {
    const { ocean, kit, extras, view } = state;
    const { depthM, levelCm, storms, burst, fish, floatsE } = ocean;
    const surfaceAt = (index: number) => levelToY(levelCm[index]);
    this.layer.write(surfaceAt, (index) => depthToY(depthM[index]));
    this.line.write(
      (index) => depthToY(depthM[index] - LINE_M),
      (index) => depthToY(depthM[index] + LINE_M),
    );
    this.storms.position.x = lonToX(storms.lonE);
    this.burst.position.x = lonToX(burst.lonE);
    this.fish.position.set(
      SCHOOL.x,
      depthToY(fish.depthM),
      SCHOOL.z + fish.south * SCHOOL.southward,
    );
    this.fish.scale.setScalar(Math.max(fish.amount, SMALL));
    this.floats.forEach((float, index) => {
      const lonE = floatsE[index];
      float.position.set(lonToX(lonE), levelToY(sampleAt(levelCm, lonE)), BEHIND_GLASS_Z);
    });
    this.move('stormClouds', lonToX(storms.lonE), altitudeToY(storms.topKm * STORM_LABEL_SHARE));
    this.move('windBurst', lonToX(burst.lonE), 0.6);
    this.move('anchoveta', this.fish.position.x, this.fish.position.y);
    this.move('argo', lonToX(ARGO_AT[0]), depthToY(kit.argoDepthM));
    this.move('satellite', kit.satelliteX, SATELLITE_Y);
    this.moveWave('kelvinWave', 'kelvin', state);
    this.moveWave('rossbyWave', 'rossby', state);
    this.show('tradeWind', view.wind);
    this.show('windBurst', view.wind && burst.strength > 0);
    this.show('stormClouds', view.clouds);
    this.show('airLoop', extras.airLoop && view.wind);
    this.show('floats', extras.floats);
    this.show('thermometer', extras.thermometer);
    (['buoys', 'argo', 'satellite'] as const).forEach((id) => this.show(id, extras.kit));
    this.show('wholeOcean', view.trueShape);
    this.flattenGoal = Number(view.trueShape);
    if (this.stillness) this.settle();
  }

  update(deltaSeconds: number): boolean {
    if (this.flatten === this.flattenGoal) return false;
    const step = deltaSeconds / FLATTEN_SECONDS;
    const left = this.flattenGoal - this.flatten;
    this.flatten =
      Math.abs(left) <= step ? this.flattenGoal : this.flatten + Math.sign(left) * step;
    this.squash();
    return this.flatten !== this.flattenGoal;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.anchors;
  }

  region: Assembly['region'] = (id, shape) => regionFromSpec(REGION_BOXES[shape][id]);

  warmUp(): void {}

  dispose(): void {
    this.root.removeFromParent();
    this.tracker.dispose();
  }

  private homeOf(id: PartId): Group {
    const inSky: readonly PartId[] = ['stormClouds', 'airLoop', 'tradeWind', 'windBurst'];
    return inSky.includes(id) || id === 'satellite' ? this.sky : this.ocean;
  }

  private groupOf(id: PartId): Group {
    return this.groups.get(id) ?? this.root;
  }

  private show(id: PartId, visible: boolean): void {
    this.groupOf(id).visible = visible;
  }

  private block(
    id: PartId | typeof STRUCTURE_GROUP,
    color: string,
    x: Extent,
    y: Extent,
    z: Extent,
    seeThrough = false,
  ): Mesh {
    const finish = seeThrough ? { color, ...SEE_THROUGH } : { color };
    const [minX, maxX] = x;
    const [minY, maxY] = y;
    const [minZ, maxZ] = z;
    const geometry = box({ minX, maxX, minY, maxY, minZ, maxZ });
    const mesh = finishMesh(this.context, geometry, id, finish);
    (id === STRUCTURE_GROUP ? this.ocean : this.groupOf(id)).add(mesh);
    return mesh;
  }

  private strip(id: PartId, finish: MaterialFinish, z: number): Strip {
    const geometry = stripGeometry();
    const mesh = finishMesh(this.context, geometry, id, finish);
    mesh.frustumCulled = false;
    this.groupOf(id).add(mesh);
    const position = geometry.getAttribute('position');
    return {
      mesh,
      write: (topAt, bottomAt) => {
        SAMPLE_LONS.forEach((lonE, index) => {
          const at = index * CORNERS;
          position.setXYZ(at, lonToX(lonE), topAt(index), z);
          position.setXYZ(at + 1, lonToX(lonE), bottomAt(index), z);
        });
        position.needsUpdate = true;
        geometry.computeVertexNormals();
      },
    };
  }

  private buildWater(): void {
    const { floor, north, south } = SLAB;
    this.block(
      'coldWater',
      SEA.plainCold,
      [-HALF_WIDTH, HALF_WIDTH],
      [floor, -0.1],
      [north, south],
    );
    this.block('coldWater', SEA.plainCold, [BAY.west, HALF_WIDTH], [floor, -0.1], [0, BAY.south]);
    this.block('seaSurface', SEA.plainWarm, [-HALF_WIDTH, HALF_WIDTH], [-0.1, 0], [north, south]);
    this.block('seaSurface', SEA.plainWarm, [BAY.west, HALF_WIDTH], [-0.1, 0], [0, BAY.south]);
    this.block(
      'upwelling',
      MARKERS.upwelling,
      [UPWELLING_X - SMALL, UPWELLING_X + SMALL],
      [-1.6, -0.2],
      [4.52, 4.6],
    );
  }

  private buildLand(): void {
    const { west, east, floor, north } = SLAB;
    this.block(STRUCTURE_GROUP, LAND.rock, [west, -HALF_WIDTH], [floor, 0], [north, 0]);
    this.block(STRUCTURE_GROUP, LAND.rock, [HALF_WIDTH, east], [floor, 0.2], [north, BAY.south]);
    this.block('southAmerica', LAND.ridge, [13, east], [0.2, altitudeToY(5)], [-4, BAY.south]);
    this.block('indonesia', LAND.forest, [west, -12.3], [0, 0.4], [latToZ(7), 0]);
    ISLANDS.forEach(({ lonE, latN, halfLon, halfLat, heightKm }) =>
      this.block(
        'indonesia',
        LAND.forest,
        [lonToX(lonE - halfLon), lonToX(lonE + halfLon)],
        [0, altitudeToY(heightKm)],
        [latToZ(latN + halfLat), latToZ(latN - halfLat)],
      ),
    );
  }

  private buildAir(): void {
    WIND_LONS_E.forEach((lonE) => {
      const x = lonToX(lonE);
      this.block('tradeWind', AIR.trade, [x - 1, x + 1], [0.35, 0.42], [-0.9, -0.7]);
    });
    const high = altitudeToY(15);
    this.block('airLoop', AIR.trade, [-8, lonToX(LOOP_SINK_E)], [high, high + SMALL], [-1, -0.8]);
  }

  private buildKit(): void {
    const { west, east, north, south } = THERMOMETER_BOX;
    this.block(
      'thermometer',
      MARKERS.thermometer,
      [west, east],
      [0.02, 0.06],
      [north, south],
      true,
    );
    BUOY_LONS_E.forEach((lonE) => {
      const x = lonToX(lonE);
      this.block('buoys', MARKERS.buoy, [x - SMALL, x + SMALL], [0, 0.3], [-0.4, -0.15]);
      this.block('buoys', MARKERS.buoy, [x - 0.01, x + 0.01], [SLAB.floor, 0], [0.02, 0.04]);
    });
  }

  private placeAnchors(): void {
    const face = 0.1;
    const places: Readonly<Record<PartId, Point>> = {
      warmLayer: [lonToX(LAYER_LABEL_E), depthToY(75), face],
      thermocline: [lonToX(LINE_LABEL_E), depthToY(120), face],
      coldWater: [lonToX(COLD_LABEL_E), depthToY(215), face],
      seaSurface: [0, 0, -3],
      tradeWind: [lonToX(WIND_LONS_E[2]), 0.45, -0.8],
      windBurst: [0, 0.6, -0.8],
      stormClouds: [0, 4, -1],
      airLoop: [3, altitudeToY(15), -0.9],
      kelvinWave: [0, 0, face],
      rossbyWave: [0, 0, face],
      floats: [lonToX(FLOAT_HOMES_E[4]), 0.2, BEHIND_GLASS_Z],
      upwelling: [UPWELLING_X, -1.1, SCHOOL.z],
      anchoveta: [SCHOOL.x, -0.4, SCHOOL.z],
      thermometer: [(THERMOMETER_BOX.west + THERMOMETER_BOX.east) / 2, 0.1, -1],
      indonesia: [lonToX(118), 0.5, -1.4],
      southAmerica: [13.6, 1.7, 1],
      buoys: [lonToX(BUOY_LONS_E[6]), 0.3, BEHIND_GLASS_Z],
      argo: [lonToX(ARGO_AT[0]), 0, face],
      satellite: [0, SATELLITE_Y, 0],
      wholeOcean: [0, depthToY(1500), face],
    };
    PART_IDS.forEach((id) => this.anchors.set(id, anchorAt(this.groupOf(id), ...places[id])));
  }

  private move(id: PartId, x: number, y: number): void {
    const anchor = this.anchors.get(id);
    anchor?.position.setX(x);
    anchor?.position.setY(y);
  }

  private moveWave(id: PartId, kind: WaveKind, { ocean }: AssemblyState): void {
    const pulse = leadPulse(ocean.pulses, kind);
    this.show(id, pulse !== null);
    if (pulse) this.move(id, lonToX(pulse.lonE), depthToY(sampleAt(ocean.depthM, pulse.lonE)));
  }

  private settle(): void {
    this.flatten = this.flattenGoal;
    this.squash();
  }

  private squash(): void {
    const share = easeInOutCubic(this.flatten);
    this.ocean.scale.y = flattenedScale(TRUE_OCEAN_SCALE, share);
    this.sky.scale.y = flattenedScale(TRUE_SKY_SCALE, share);
  }
}

export function* composePlaceholder(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  const assembly = new PlaceholderAssembly(resources, state);
  yield;
  return assembly;
}
