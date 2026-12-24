import { Group, Object3D, PointLight } from 'three';
import type { Box3 } from 'three';
import { clamp, easeInOutCubic, lerp, smoothstep, toRadians } from '@core/math';
import type { MaterialLibrary, PartGroup } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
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
import { ANCHOR_IDS, PART_IDS } from '../ids';
import { heightAt } from '../model/flight';
import {
  MM_PER_M,
  REAL_SIZE,
  SHELL,
  SHELL_ON_STAND,
  TUBE,
  pairPlace,
  starPlace,
} from '../model/geometry';
import { CLIMB_FROM, LAUNCH_FROM, REVEAL } from '../model/phases';
import { starList } from '../model/packing';
import { regionSpec } from '../model/regions';
import { setOf } from '../model/shots';
import { reach, starPosition } from '../model/starMotion';
import { NIGHT } from '../theme';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { PLACES, chargePlace, cutStarPlace, skyStar, trailStar } from './labelPlaces';
import { buildBench } from './parts/bench';
import type { Bench } from './parts/bench';
import { buildBurst } from './parts/burst';
import type { Burst } from './parts/burst';
import { buildClimber } from './parts/climber';
import type { Climber } from './parts/climber';
import type { PartContext } from './parts/context';
import { CRACK_FROM, buildCrack } from './parts/crack';
import type { Crack } from './parts/crack';
import { CORE_SHARE, buildCutStar } from './parts/cutStar';
import type { CutStar } from './parts/cutStar';
import { buildLake } from './parts/lake';
import { TUBE_FOOT, buildLaunchTube } from './parts/launchTube';
import type { LaunchTube } from './parts/launchTube';
import { buildNight, createNightLight } from './parts/night';
import type { NightLight } from './parts/night';
import { buildShell } from './parts/shell';
import type { Shell } from './parts/shell';
import { buildShoreline, lampPlaces } from './parts/shoreline';
import { buildFlash, buildSmoke } from './parts/smoke';
import type { Flash, Smoke } from './parts/smoke';
import { meanTone, shownColor } from './parts/starShader';
import { buildWake } from './parts/wake';
import type { Wake } from './parts/wake';

const QUARTER_TURN = Math.PI / 2;
const SWAY = { from: toRadians(-14), to: toRadians(10) } as const;
const SHOWS_SHELL: readonly CameraView[] = ['bench', 'tube', 'ride', 'pair'];
const EASE_S = { turn: 0.9, cut: 0.5, tint: 0.4 } as const;
const FLASH_REACH_M = { far: 62, close: 0.16 } as const;
const FLASH_ON_SKY = 0.3;
const FLASH_TONE = shownColor(NIGHT.flash);
const FULL_GLOW_STARS = 220;
const LEAST_GLOW_RADIUS_M = 8;
const TRAIL_LABEL_LAG_S = 0.32;
const TRAIL_SHOWS_AT_S = 0.2;
const EMBER_LIGHT = { power: 420, reach: 70, ahead: 9 } as const;
const GAS_LIGHT = { power: 34000, reach: 620, below: 150, ahead: 40 } as const;
const LIGHT_DECAY = 2;
const TUBE_LABEL = { above: 130, least: 260, most: 800, x: -81 } as const;
const GAS_LABEL = { share: 0.42, side: 18, jet: 120 } as const;
const CHARGE_LABEL: Point = [22, 22, 12];
const BURN_LABEL_TURN = toRadians(38);
const FACE_LIFT = 0.03;
const OLDEST_WAKE_SPEED = 30;

type Eased = keyof typeof EASE_S;

interface Parts {
  readonly tracker: ResourceTracker;
  readonly bench: Bench;
  readonly shell: Shell;
  readonly tube: LaunchTube;
  readonly burst: Burst;
  readonly smoke: Smoke;
  readonly flash: Flash;
  readonly climber: Climber;
  readonly crack: Crack;
  readonly wake: Wake;
  readonly star: CutStar;
  readonly skySet: Group;
  readonly night: NightLight;
}

function plus([x, y, z]: Point, [byX, byY, byZ]: Point): Point {
  return [x + byX, y + byY, z + byZ];
}

function turned([x, y, z]: Point, turn: number): Point {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return [x * cos + z * sin, y, z * cos - x * sin];
}

class FireworkAssembly implements Assembly {
  readonly root = new Group();
  private readonly parts: Parts;
  private readonly still: boolean;
  private readonly glow = new PointLight(NIGHT.trail, 0, 1, LIGHT_DECAY);
  private readonly anchors = new Map<AnchorId, Object3D>();
  private readonly labels = new Map<PartId, Object3D>();
  private readonly shares: Record<Eased, number>;
  private state: AssemblyState;
  private view: CameraView = 'bench';
  private shape: AreaShape = 'tall';
  private flashStrength = 0;

  constructor(parts: Parts, state: AssemblyState, still: boolean) {
    this.parts = parts;
    this.state = state;
    this.still = still;
    this.shares = this.wanted;
    const { bench, shell, tube, crack, wake, star, skySet, burst } = parts;
    ANCHOR_IDS.forEach((id) => this.anchors.set(id, new Object3D()));
    this.anchors.set('star', star.root);
    PART_IDS.forEach((id) => this.labels.set(id, new Object3D()));
    shell.root.name = 'shell';
    tube.root.name = 'tube';
    skySet.name = 'sky';
    star.root.name = 'star';
    crack.root.scale.setScalar(REAL_SIZE);
    wake.root.scale.setScalar(REAL_SIZE);
    skySet.add(burst.root, parts.smoke.root, parts.flash.root, parts.climber.points);
    skySet.add(crack.root, wake.root);
    this.root.add(bench.root, shell.root, tube.root, skySet, star.root, this.glow);
    this.root.add(this.anchor('shell'), this.anchor('burst'));
    this.hangLabels();
    this.refresh();
  }

  setState(state: AssemblyState): void {
    this.state = state;
    if (this.still) Object.assign(this.shares, this.wanted);
    this.refresh();
  }

  show(view: CameraView, shape: AreaShape): void {
    if (view !== this.view) Object.assign(this.shares, this.wanted);
    this.view = view;
    this.shape = shape;
    this.refresh();
  }

  setFlash(strength: number): void {
    if (strength === this.flashStrength) return;
    this.flashStrength = strength;
    this.refreshFlash();
    this.refreshNight();
  }

  update(deltaSeconds: number): boolean {
    const { wanted, shares } = this;
    const moving = (Object.keys(EASE_S) as Eased[]).filter((id) => shares[id] !== wanted[id]);
    if (moving.length === 0) return false;
    moving.forEach((id) => {
      const step = deltaSeconds / EASE_S[id];
      shares[id] += clamp(wanted[id] - shares[id], -step, step);
    });
    this.refresh();
    return moving.some((id) => shares[id] !== wanted[id]);
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.labels;
  }

  anchor(id: AnchorId): Object3D {
    return this.anchors.get(id) ?? this.root;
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

  warmUp(compile: Compile): void {
    compileHidden(this.root, (object) => void compile(object));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.glow.dispose();
    this.parts.tracker.dispose();
  }

  private get wanted(): Record<Eased, number> {
    const { angle, view } = this.state;
    return { turn: angle === 'side' ? 1 : 0, cut: view.cut ? 1 : 0, tint: view.tint ? 1 : 0 };
  }

  private get turn(): number {
    return easeInOutCubic(this.shares.turn) * QUARTER_TURN;
  }

  private get lid(): number {
    const { cut } = this.shares;
    if (this.still || this.view !== 'bench') return 1 - cut;
    return Math.max(1 - cut, 1 - smoothstep(this.state.phase, REVEAL.from, REVEAL.to));
  }

  private get sway(): number {
    if (this.still) return 0;
    return lerp(SWAY.from, SWAY.to, smoothstep(this.state.phase, 0, LAUNCH_FROM));
  }

  private get showsCrack(): boolean {
    const { phase, view, reading } = this.state;
    return this.view === 'ride' && (view.cut ? !reading.shell.whole : phase >= CRACK_FROM);
  }

  private hangLabels(): void {
    const { shell, tube, star } = this.parts;
    const homes: Partial<Record<PartId, Object3D>> = {
      casing: shell.root,
      innerStars: shell.root,
      burstCharge: shell.root,
      sheet: shell.root,
      fuse: shell.root,
      ember: shell.fuse.ember,
      tube: tube.root,
      liftCharge: tube.charge,
      gas: tube.gas,
      firstColour: star.root,
      secondColour: star.root,
      burnFront: star.root,
    };
    PART_IDS.forEach((id) => (homes[id] ?? this.root).add(this.label(id)));
    this.label('casing').position.set(...PLACES.casing);
    this.label('sheet').position.set(...PLACES.sheet);
    this.label('fuse').position.set(...PLACES.fuse);
    this.label('liftCharge').position.set(...CHARGE_LABEL);
    this.label('secondColour').position.set(0.12, -0.12, FACE_LIFT);
  }

  private label(id: PartId): Object3D {
    return this.labels.get(id) ?? this.root;
  }

  private place(id: PartId, place: Point | null): void {
    const label = this.label(id);
    label.visible = place !== null;
    if (place) label.position.set(...place);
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

  private starInSky(star: Star, age: number): Point {
    const { air, reading } = this.state;
    const { shellSpeed } = reading.burst;
    return plus(turned(starPosition(star, age, { shellSpeed, air }), this.turn), this.burstPlace());
  }

  private refresh(): void {
    const { bench, tube, skySet, star } = this.parts;
    const set = setOf(this.view);
    bench.root.visible = set !== 'sky';
    tube.root.visible = set === 'tube';
    skySet.visible = set === 'sky';
    star.root.visible = this.view === 'starPair';
    this.refreshShell();
    if (set === 'bench') bench.set(this.sway, this.lid);
    if (set === 'tube') this.refreshTube();
    if (set === 'sky') this.refreshSky();
    this.refreshGlow();
    this.refreshLabels();
  }

  private refreshShell(): void {
    const { shell } = this.parts;
    const { reading, packing } = this.state;
    const { fuseShare, lit } = reading.shell;
    const { root } = shell;
    root.visible = SHOWS_SHELL.includes(this.view) && !this.showsCrack;
    root.position.set(...this.shellPlace());
    root.scale.setScalar(this.view === 'ride' ? REAL_SIZE : 1);
    this.anchor('shell').position.copy(root.position);
    shell.setPacking(packing);
    shell.setTint(this.shares.tint);
    shell.setLid(this.lid);
    shell.fuse.set(fuseShare, lit);
    if (this.view === 'bench') shell.setTurn(this.sway);
    else shell.setTurn(this.view === 'pair' ? this.turn : 0);
  }

  private refreshTube(): void {
    const { bench, tube } = this.parts;
    const { phase, reading } = this.state;
    bench.standIn(TUBE_FOOT);
    tube.set(phase, TUBE.shellStart + reading.shell.travel);
  }

  private refreshSky(): void {
    const { burst, smoke, climber, crack, wake, star } = this.parts;
    const { reading, packing, phase, air, view } = this.state;
    const { burstAge: age, clock, beat } = reading;
    const close = this.view === 'ride';
    const place = this.burstPlace();
    burst.setPacking(packing);
    burst.root.position.set(...place);
    burst.set({
      age,
      phase,
      climb: reading.burst.shellSpeed,
      air,
      turn: this.turn,
      close,
      compared: this.view === 'skyWide' && air === 'off',
    });
    smoke.root.position.set(...place);
    smoke.setAge(close ? null : age);
    climber.set(beat === 'climb' && !close ? clock : null);
    crack.root.visible = false;
    wake.root.visible = false;
    if (close) {
      const [fastest] = starList(packing);
      crack.root.position.set(...this.shellPlace());
      crack.set({
        phase,
        age,
        cut: view.cut,
        reach: reach(fastest.speed, fastest.size, age ?? 0) * MM_PER_M,
      });
      wake.root.position.set(...this.shellPlace());
      const { speed, whole } = reading.shell;
      const flying = beat === 'climb' && whole && phase >= CLIMB_FROM;
      wake.set(reading.shell.height, flying ? clamp(speed / OLDEST_WAKE_SPEED, 0.25, 1) : 0);
    }
    if (this.view === 'starPair') {
      star.root.position.set(...plus(place, starPlace(this.shape)));
      const { radiusShare, changed } = reading.burst;
      star.set({ share: radiusShare, changed, phase, tint: this.shares.tint });
    }
    this.refreshFlash();
    this.refreshNight();
  }

  private refreshFlash(): void {
    const { flash } = this.parts;
    const close = this.view === 'ride';
    flash.root.position.set(...this.burstPlace());
    flash.set(this.flashStrength, close ? FLASH_REACH_M.close : FLASH_REACH_M.far);
  }

  private refreshNight(): void {
    const { night } = this.parts;
    const { reading, packing, phase } = this.state;
    const { height, width, glow, changed } = reading.burst;
    const { first, second } = meanTone(packing);
    const many = Math.sqrt(Math.min(starList(packing).length / FULL_GLOW_STARS, 1));
    night.uBurst.value.set(0, height, 0);
    night.uRadius.value = Math.max(width / 2, LEAST_GLOW_RADIUS_M);
    night.uTime.value = phase;
    night.uGlow.value.lerpVectors(first, second, changed).multiplyScalar(glow * many);
    night.uGlow.value.addScaledVector(FLASH_TONE, this.flashStrength * FLASH_ON_SKY);
  }

  private refreshGlow(): void {
    const { shell, tube } = this.parts;
    const { lit } = this.state.reading.shell;
    const [x, y, z] = this.shellPlace();
    if (this.view === 'tube' && tube.gas.visible) {
      this.glow.position.set(x, Math.max(y - GAS_LIGHT.below, 20), z + GAS_LIGHT.ahead);
      this.glow.intensity = GAS_LIGHT.power * tube.blaze;
      this.glow.distance = GAS_LIGHT.reach;
      return;
    }
    const shown = shell.root.visible && lit && this.lid < 1;
    const scale = shell.root.scale.x;
    const { position } = shell.fuse.ember;
    this.glow.position.set(x, y + position.y * scale, z + (position.z + EMBER_LIGHT.ahead) * scale);
    this.glow.intensity = shown ? EMBER_LIGHT.power * scale * scale : 0;
    this.glow.distance = EMBER_LIGHT.reach * scale;
  }

  private refreshLabels(): void {
    const { packing, reading, view } = this.state;
    const { tube } = this.parts;
    const [x, y, z] = this.shellPlace();
    this.place('burstCharge', chargePlace(packing));
    this.place('innerStars', cutStarPlace(packing, true));
    this.label('sheet').visible = packing === 'heart';
    const scale = this.view === 'ride' ? REAL_SIZE : 1;
    const outside = PLACES.outside.map((reachOut) => reachOut * scale);
    const spark = this.view === 'shore';
    this.place('shell', spark ? [x, y, z] : [x + outside[0], y + outside[1], z + outside[2]]);
    const low = clamp(y + TUBE_LABEL.above, TUBE_LABEL.least, TUBE_LABEL.most);
    this.place('tube', [TUBE_LABEL.x, low, 0]);
    const free = tube.gasTop - (TUBE.length + SHELL.radius);
    const gasAt = free > 0 ? TUBE.length + GAS_LABEL.jet : (y - SHELL.radius) * GAS_LABEL.share;
    this.place('gas', [GAS_LABEL.side, Math.max(gasAt, 24), 6]);
    this.placeStarLabels();
    const { radiusShare } = reading.burst;
    const first = radiusShare > CORE_SHARE + FACE_LIFT * 2;
    this.place('firstColour', first ? [-(radiusShare + CORE_SHARE) / 2, 0.06, FACE_LIFT] : null);
    this.place(
      'burnFront',
      radiusShare > 0
        ? [
            Math.cos(BURN_LABEL_TURN) * radiusShare,
            Math.sin(BURN_LABEL_TURN) * radiusShare,
            FACE_LIFT,
          ]
        : null,
    );
    if (!view.cut && this.view === 'ride') this.label('burstCharge').visible = false;
  }

  private placeStarLabels(): void {
    const { packing, reading } = this.state;
    const { root } = this.parts.shell;
    const { burstAge: age } = reading;
    if (root.visible && this.view !== 'tube') {
      const spot = cutStarPlace(packing, false) ?? PLACES.casing;
      const [x, y, z] = turned(spot, root.rotation.y);
      const { scale, position } = root;
      this.place('stars', [
        position.x + x * scale.x,
        position.y + y * scale.x,
        position.z + z * scale.x,
      ]);
    } else {
      const star = skyStar(packing);
      const lit = age !== null && age < star.burn;
      this.place('stars', lit ? this.starInSky(star, age) : null);
    }
    const star = trailStar(packing);
    const drawn = age !== null && age > TRAIL_SHOWS_AT_S;
    const shed = drawn ? clamp(age - TRAIL_LABEL_LAG_S, 0.05, star.burn - 0.1) : 0;
    this.place('trail', drawn ? this.starInSky(star, shed) : null);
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
  const tube = buildLaunchTube(context);
  yield;
  const night = createNightLight();
  const skySet = new Group();
  skySet.add(buildNight(context, night));
  yield;
  skySet.add(buildLake(context, night, lampPlaces()), buildShoreline(context));
  yield;
  const burst = buildBurst(context);
  yield;
  const crack = buildCrack(context, shell.kraft);
  yield;
  const parts: Parts = {
    tracker,
    bench,
    shell,
    tube,
    burst,
    smoke: buildSmoke(context, night),
    flash: buildFlash(context),
    climber: buildClimber(context),
    crack,
    wake: buildWake(context),
    star: buildCutStar(context),
    skySet,
    night,
  };
  yield;
  return new FireworkAssembly(parts, state, context.stillness);
}
