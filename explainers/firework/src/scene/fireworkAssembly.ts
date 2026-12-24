import { Group, Object3D } from 'three';
import type { Box3 } from 'three';
import { clamp, easeInOutCubic, lerp, smoothstep, toRadians } from '@core/math';
import type { MaterialLibrary, PartGroup } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import type {
  AnchorId,
  AreaShape,
  AssemblyState,
  CameraView,
  PartId,
  Point,
  RegionId,
} from '../ids';
import { ANCHOR_IDS, PART_IDS } from '../ids';
import { heightAt } from '../model/flight';
import { REAL_SIZE, SHELL_ON_STAND, TUBE, pairPlace } from '../model/geometry';
import { LAUNCH_FROM, REVEAL } from '../model/phases';
import { regionSpec } from '../model/regions';
import { setOf } from '../model/shots';
import type { Assembly, AssemblyResources } from './assembly';
import { buildBench } from './parts/bench';
import type { Bench } from './parts/bench';
import { buildBurst } from './parts/burst';
import type { Burst } from './parts/burst';
import type { PartContext } from './parts/context';
import { buildLake } from './parts/lake';
import { buildNight, createNightLight } from './parts/night';
import type { NightLight } from './parts/night';
import { buildShell } from './parts/shell';
import type { Shell } from './parts/shell';
import { buildShoreline, lampPlaces } from './parts/shoreline';

const QUARTER_TURN = Math.PI / 2;
const SWAY = { from: toRadians(-14), to: toRadians(10) } as const;
const SHOWS_SHELL: readonly CameraView[] = ['bench', 'tube', 'ride', 'pair'];

interface Parts {
  readonly tracker: ResourceTracker;
  readonly bench: Bench;
  readonly shell: Shell;
  readonly burst: Burst;
  readonly skySet: Group;
  readonly night: NightLight;
}

class FireworkAssembly implements Assembly {
  readonly root = new Group();
  private readonly parts: Parts;
  private readonly still: boolean;
  private readonly anchors = new Map<AnchorId, Object3D>();
  private readonly labels = new Map<PartId, Object3D>();
  private state: AssemblyState;
  private view: CameraView = 'bench';
  private shape: AreaShape = 'tall';
  private turnShare: number;

  constructor(parts: Parts, state: AssemblyState, still: boolean) {
    this.parts = parts;
    this.state = state;
    this.still = still;
    this.turnShare = state.angle === 'side' ? 1 : 0;
    ANCHOR_IDS.forEach((id) => this.anchors.set(id, new Object3D()));
    PART_IDS.forEach((id) => this.labels.set(id, new Object3D()));
    parts.shell.root.name = 'shell';
    parts.skySet.name = 'sky';
    this.root.add(
      parts.bench.root,
      parts.shell.root,
      parts.skySet,
      ...this.anchors.values(),
      ...this.labels.values(),
    );
    this.refresh();
  }

  setState(state: AssemblyState): void {
    this.state = state;
    this.refresh();
  }

  show(view: CameraView, shape: AreaShape): void {
    this.view = view;
    this.shape = shape;
    this.refresh();
  }

  setFlash(_strength: number): void {}

  update(deltaSeconds: number): boolean {
    const wanted = this.state.angle === 'side' ? 1 : 0;
    if (this.turnShare === wanted) return false;
    this.turnShare += clamp(wanted - this.turnShare, -deltaSeconds, deltaSeconds);
    this.refresh();
    return true;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.labels;
  }

  anchor(id: AnchorId): Object3D {
    return this.anchors.get(id) ?? this.root;
  }

  region(id: RegionId): Box3 {
    const { fuse } = this.state;
    return regionFromSpec(
      regionSpec(id, { shell: this.shellPlace(), burstHeight: heightAt(fuse), shape: this.shape }),
    );
  }

  dispose(): void {
    this.root.removeFromParent();
    this.parts.tracker.dispose();
  }

  private shellPlace(): Point {
    const { shell } = this.state.reading;
    if (this.view === 'bench') return SHELL_ON_STAND;
    if (this.view === 'tube') return [0, TUBE.shellStart + shell.travel, 0];
    const [x, y, z] = pairPlace(this.shape);
    if (this.view === 'pair') return [x, heightAt(this.state.fuse) + y, z];
    return [0, shell.height, 0];
  }

  private refresh(): void {
    const { bench, shell, burst, skySet, night } = this.parts;
    const { reading, view, packing, phase, fuse, air } = this.state;
    const set = setOf(this.view);
    const turn = easeInOutCubic(this.turnShare) * QUARTER_TURN;
    bench.root.visible = set === 'bench';
    skySet.visible = set === 'sky';
    shell.root.visible =
      SHOWS_SHELL.includes(this.view) && (this.view !== 'ride' || reading.shell.whole);
    shell.root.position.set(...this.shellPlace());
    shell.root.scale.setScalar(this.view === 'ride' ? REAL_SIZE : 1);
    const sway = lerp(SWAY.from, SWAY.to, smoothstep(phase, 0, LAUNCH_FROM));
    shell.setTurn(this.view === 'bench' && !this.still ? sway : this.view === 'pair' ? turn : 0);
    const revealed = this.still ? 1 : smoothstep(phase, REVEAL.from, REVEAL.to);
    const lid = view.cut ? 1 - revealed : 1;
    shell.setPacking(packing);
    shell.setLid(lid);
    shell.setTint(view.tint ? 1 : 0);
    shell.fuse.set(reading.shell.fuseShare, reading.shell.lit);
    bench.set(sway, lid);
    burst.setPacking(packing);
    burst.root.position.set(0, heightAt(fuse), 0);
    burst.set({
      age: reading.burstAge,
      phase,
      climb: reading.burst.shellSpeed,
      air,
      turn,
      close: this.view === 'ride',
      compared: this.view === 'skyWide' && air === 'off',
    });
    night.uBurst.value.set(0, reading.burst.height, 0);
    night.uRadius.value = Math.max(reading.burst.width / 2, 8);
    night.uTime.value = phase;
    const glow = reading.burst.glow;
    night.uGlow.value.set(1, 0.4, 0.3).multiplyScalar(glow);
    this.anchor('shell').position.copy(shell.root.position);
  }
}

export function* composeFirework(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const context: PartContext = {
    materials: resources.materials as MaterialLibrary<PartGroup<PartId>>,
    textures: resources.textures,
    tracker,
    software: resources.software ?? false,
    stillness: resources.stillness ?? false,
  };
  const bench = buildBench(context);
  yield;
  const shell = buildShell(context);
  yield;
  const night = createNightLight();
  const skySet = new Group();
  skySet.add(buildNight(context, night));
  yield;
  skySet.add(buildLake(context, night, lampPlaces()), buildShoreline(context));
  yield;
  const burst = buildBurst(context);
  skySet.add(burst.root);
  yield;
  return new FireworkAssembly(
    { tracker, bench, shell, burst, skySet, night },
    state,
    context.stillness,
  );
}
