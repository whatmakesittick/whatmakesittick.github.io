import { Group, Object3D, PointLight, SRGBColorSpace, Vector3 } from 'three';
import { clamp, easeInOutCubic, lerp, smoothstep, toRadians } from '@core/math';
import type { MaterialLibrary, PartGroup } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { compileHidden } from '@core/scene/warmUp';
import type { AnchorId, AreaShape, AssemblyState, CameraView, PartId, Point, Star } from '../ids';
import { PART_IDS } from '../ids';
import { heightAt } from '../model/flight';
import {
  MM_PER_M,
  REAL_SIZE,
  SHELL,
  SHELL_ON_STAND,
  SIDE_TURN,
  TUBE,
  starPlace,
  turned,
} from '../model/geometry';
import { FLASH, LAUNCH_FROM, REVEAL } from '../model/phases';
import { starList } from '../model/packing';
import { regionSpec } from '../model/regions';
import { setOf } from '../model/shots';
import { reach, starPosition } from '../model/starMotion';
import { NIGHT } from '../theme';
import type { Assembly, AssemblyResources, CloseUpSubject } from './assembly';
import {
  PLACES,
  casingPlace,
  chargePlace,
  cutStarTop,
  cutStarPlace,
  fusePlace,
  sheetPlace,
  skyStar,
  trailStar,
} from './labelPlaces';
import {
  CLIMB_EMBERS,
  EMBER_TONE,
  FLASH_ON_FAR_SKY,
  FLASH_TONE,
  LEAST_GLOW_RADIUS_M,
  burstLight,
  crowdShare,
  mergedLight,
} from './burstLight';
import { buildFinaleShow } from './finaleShow';
import type { FinaleShow } from './finaleShow';
import { buildAura } from './parts/aura';
import { buildBench } from './parts/bench';
import type { Bench } from './parts/bench';
import { buildBurst, starShapes } from './parts/burst';
import type { Burst } from './parts/burst';
import { buildClimber } from './parts/climber';
import type { Climber } from './parts/climber';
import type { PartContext } from './parts/context';
import { CRACK_FROM, buildCrack } from './parts/crack';
import type { Crack } from './parts/crack';
import { CORE_SHARE, STAR_TURN, buildCutStar } from './parts/cutStar';
import type { CutStar } from './parts/cutStar';
import { buildFlash } from './parts/flash';
import type { Flash } from './parts/flash';
import { buildLake } from './parts/lake';
import { TUBE_FOOT, buildLaunchTube } from './parts/launchTube';
import type { LaunchTube } from './parts/launchTube';
import { buildNight, createNight } from './parts/night';
import { createPictureFrame } from './parts/picture';
import type { PictureFrame } from './parts/picture';
import type { Night } from './parts/night';
import { buildShell } from './parts/shell';
import type { Shell } from './parts/shell';
import { buildShoreline, lampPlaces } from './parts/shoreline';
import { buildSmoke } from './parts/smoke';
import type { Smoke } from './parts/smoke';
import { buildWake } from './parts/wake';
import type { Wake } from './parts/wake';

const SWAY = { from: toRadians(-14), to: toRadians(10) } as const;
const SHOWS_SHELL: readonly CameraView[] = ['bench', 'tube', 'ride'];
const EASE_S = { turn: 0.9, cut: 0.5, tint: 0.4 } as const;
const FLASH_ON_SKY = { far: FLASH_ON_FAR_SKY, close: 0.3 } as const;
const EMBERS_ON_SKY = { climb: CLIMB_EMBERS, end: 0.3 } as const;
const TRAIL_LABEL_LAG_S = 0.32;
const TRAIL_SHOWS_AT_S = 0.2;
const EMBER_LIGHT = { power: 420, reach: 70, ahead: 12 } as const;
const GAS_LIGHT = { power: 34000, reach: 620, below: 150, ahead: 40 } as const;
const BURST_LIGHT = { power: 2100, reach: 900 } as const;
const LIGHT_DECAY = { shell: 2, burst: 1 } as const;
const TUBE_LABEL = { above: 130, least: 260, most: 800, x: -81 } as const;
const GAS_LABEL = { share: 0.42, side: 18, jet: 120, least: 24, ahead: 6 } as const;
const CHARGE_LABEL: Point = [22, 22, 12];
const BURN_LABEL_TURN = toRadians(38);
const FACE_LIFT = 0.03;
const CORE_LABEL: Point = [0.12, -0.12, FACE_LIFT];
const FULL_WAKE_SPEED = 30;
const LEAST_WAKE = 0.25;
const HALF_SHELL_MIDDLE = 31;
const WAKE_ENDS_AT = -6;

type Eased = keyof typeof EASE_S;
const EASED = Object.keys(EASE_S) as Eased[];

interface Parts {
  readonly tracker: ResourceTracker;
  readonly bench: Bench;
  readonly shell: Shell;
  readonly tube: LaunchTube;
  readonly burst: Burst;
  readonly aura: Object3D | null;
  readonly haze: Vector3;
  readonly smoke: Smoke;
  readonly flash: Flash;
  readonly climber: Climber;
  readonly crack: Crack;
  readonly wake: Wake;
  readonly star: CutStar;
  readonly skySet: Group;
  readonly night: Night;
  readonly frame: PictureFrame;
  readonly makeFinale: () => FinaleShow;
}

function plus([x, y, z]: Point, [byX, byY, byZ]: Point): Point {
  return [x + byX, y + byY, z + byZ];
}

function assemble(parts: Parts, first: AssemblyState, still: boolean): Assembly {
  const { bench, shell, tube, burst, aura, haze, smoke, flash, climber, crack, wake, star } = parts;
  const { skySet, night, frame } = parts;
  const single = new Group();
  const root = new Group();
  const glow = new PointLight(NIGHT.trail);
  const labels = new Map(PART_IDS.map((id) => [id, new Object3D()]));
  const anchors: Readonly<Record<AnchorId, Object3D>> = {
    shell: new Object3D(),
    burst: new Object3D(),
    star: star.root,
  };
  const wanted = ({ angle, view }: AssemblyState): Record<Eased, number> => ({
    turn: angle === 'side' ? 1 : 0,
    cut: view.cut ? 1 : 0,
    tint: view.tint ? 1 : 0,
  });
  const shares = wanted(first);
  let state = first;
  let shown: CameraView = 'bench';
  let shape: AreaShape = 'tall';
  let flashStrength = 0;
  let finale: FinaleShow | null = null;
  let shellLook = '';

  const settle = () => Object.assign(shares, wanted(state));
  const turnNow = () => easeInOutCubic(shares.turn) * SIDE_TURN;
  const swayNow = () =>
    still ? 0 : lerp(SWAY.from, SWAY.to, smoothstep(state.phase, 0, LAUNCH_FROM));

  const lidNow = () => {
    const closed = 1 - shares.cut;
    if (still || shown !== 'bench') return closed;
    return Math.max(closed, 1 - smoothstep(state.phase, REVEAL.from, REVEAL.to));
  };

  const showsCrack = () => {
    const { phase, view, reading } = state;
    return shown === 'ride' && (view.cut ? !reading.shell.whole : phase >= CRACK_FROM);
  };

  const burstPlace = (): Point => [0, heightAt(state.fuse), 0];

  const shellPlace = (): Point => {
    const { height, travel } = state.reading.shell;
    if (shown === 'bench') return SHELL_ON_STAND;
    if (shown === 'tube') return [0, TUBE.shellStart + travel, 0];
    return [0, height, 0];
  };

  const starInSky = (seen: Star, age: number): Point => {
    const { shellSpeed } = state.reading.burst;
    const place = starPosition(seen, age, { shellSpeed, air: state.air });
    return plus(turned(place, turnNow()), burstPlace());
  };

  const label = (id: PartId) => labels.get(id) ?? root;

  const place = (id: PartId, at: Point | null) => {
    label(id).visible = at !== null;
    if (at) label(id).position.set(...at);
  };

  const hang = (id: PartId, home: Object3D, at?: Point) => {
    home.add(label(id));
    if (at) place(id, at);
  };

  const hangLabels = () => {
    root.add(label('shell'), label('stars'), label('trail'));
    hang('casing', shell.root);
    hang('fuse', shell.root);
    hang('sheet', shell.root);
    hang('innerStars', shell.root);
    hang('burstCharge', shell.root);
    hang('ember', shell.fuse.ember);
    hang('tube', tube.root);
    hang('liftCharge', tube.charge, CHARGE_LABEL);
    hang('gas', tube.gas);
    hang('firstColour', star.root);
    hang('secondColour', star.root, CORE_LABEL);
    hang('burnFront', star.root);
  };

  const refreshShell = () => {
    const { fuseShare, lit } = state.reading.shell;
    shell.root.visible = SHOWS_SHELL.includes(shown) && !showsCrack();
    shell.root.position.set(...shellPlace());
    shell.root.scale.setScalar(shown === 'ride' ? REAL_SIZE : 1);
    anchors.shell.position.copy(shell.root.position);
    shell.setPacking(state.packing);
    shell.setTint(shares.tint);
    shell.setLid(lidNow());
    shell.fuse.set(fuseShare, lit);
    if (shown === 'bench') shell.setTurn(swayNow());
    else shell.setTurn(shown === 'tube' ? 0 : turnNow());
    shellLook = [state.packing, ...EASED.map((id) => shares[id])].join();
  };

  const emberShare = (burning: number) => {
    const { shell: flying, burst: seen } = state.reading;
    if (flying.whole) return shown === 'ride' ? 0 : EMBERS_ON_SKY.climb;
    return (1 - burning) * smoothstep(seen.changed, 0, 1) * EMBERS_ON_SKY.end;
  };

  const refreshNight = () => {
    const { reading, packing, phase } = state;
    const { tone, burning } = burstLight(starList(packing), reading.burstAge ?? 0);
    const { height } = reading.shell.whole ? reading.shell : reading.burst;
    const flashShare = FLASH_ON_SKY[shown === 'ride' ? 'close' : 'far'];
    const place = new Vector3(0, height, 0);
    const radius = Math.max(reading.burst.width / 2, LEAST_GLOW_RADIUS_M);
    tone
      .addScaledVector(FLASH_TONE, flashStrength * flashShare)
      .addScaledVector(EMBER_TONE, emberShare(burning));
    night.give([{ glow: tone, place, radius }]);
    haze.copy(tone);
    night.uTime.value = phase;
    frame.uMiddle.value.copy(place);
    frame.uReach.value = radius;
    frame.uTight.value = 1;
    frame.detail = 1;
    frame.subject = burst.bright;
    aura?.position.copy(place);
  };

  const refreshFinale = () => {
    if (state.finale === null) return;
    if (!finale) {
      finale = parts.makeFinale();
      skySet.add(finale.root);
    }
    finale.set(state.finale, state.packing, flashStrength);
    if (aura) {
      aura.visible = true;
      aura.position.copy(frame.uMiddle.value);
    }
    refreshGlow();
  };

  const refreshFlash = () => {
    if (shown === 'finale') {
      refreshFinale();
      return;
    }
    flash.root.position.set(...burstPlace());
    flash.set(flashStrength, shown === 'ride');
    refreshNight();
    refreshGlow();
  };

  const refreshRide = () => {
    const { reading, packing, phase, view } = state;
    const { speed, whole, height } = reading.shell;
    const [fastest] = starList(packing);
    const age = reading.burstAge;
    [crack.root, wake.root].forEach((group) => group.position.set(...shellPlace()));
    crack.set({
      phase,
      age,
      cut: view.cut,
      turn: turnNow(),
      reach: reach(fastest.speed, fastest.size, age ?? 0) * MM_PER_M,
    });
    const least = LEAST_WAKE * smoothstep(speed, WAKE_ENDS_AT, 0);
    wake.set(height, whole ? clamp(speed / FULL_WAKE_SPEED, least, 1) : 0);
  };

  const refreshSky = () => {
    const { reading, packing, phase, air } = state;
    const { burstAge: age, clock, beat } = reading;
    const { shellSpeed: climb, radiusShare: share, changed } = reading.burst;
    const close = shown === 'ride';
    [burst.root, smoke.root, anchors.burst].forEach((group) => group.position.set(...burstPlace()));
    anchors.burst.position.y = reading.burst.height;
    burst.setPacking(packing);
    const compared = shown === 'skyWide' && air === 'off';
    burst.set({ age, phase, climb, air, turn: turnNow(), close, compared });
    if (aura) aura.visible = age !== null && !close;
    const thickness = smoothstep(phase, FLASH.from, FLASH.peak);
    smoke.set(close ? null : age, crowdShare(starList(packing).length) * thickness);
    climber.set(beat === 'climb' && !close ? clock : null);
    crack.root.visible = false;
    wake.root.visible = false;
    if (close) refreshRide();
    if (shown === 'starPair') {
      star.root.position.set(...plus(burstPlace(), starPlace(shape)));
      star.root.rotation.set(...STAR_TURN[shape]);
      star.set({ share, changed, phase, tint: shares.tint });
    }
    refreshFlash();
  };

  const lightFromBurst = () => {
    const light = mergedLight(night.lights);
    glow.position.copy(light.place);
    glow.color.setRGB(...light.glow.toArray(), SRGBColorSpace);
    glow.intensity = BURST_LIGHT.power;
    glow.distance = BURST_LIGHT.reach;
    glow.decay = LIGHT_DECAY.burst;
  };

  const refreshGlow = () => {
    const isBurning = shown === 'finale' || !state.reading.shell.whole;
    if (setOf(shown) === 'sky' && shown !== 'ride' && isBurning) {
      lightFromBurst();
      return;
    }
    glow.color.set(NIGHT.trail);
    const [x, y, z] = shellPlace();
    const inGas = shown === 'tube' && tube.gas.visible;
    const lit = shell.root.visible && state.reading.shell.lit && lidNow() < 1;
    const { power, reach: far, ahead } = inGas ? GAS_LIGHT : EMBER_LIGHT;
    const scale = shell.root.scale.x;
    const { position } = shell.fuse.ember;
    const drop = inGas ? Math.max(-GAS_LIGHT.below, 20 - y) : position.y;
    const [aheadX, , aheadZ] = turned([0, 0, ahead * scale], shell.root.rotation.y);
    glow.position.set(x + aheadX, y + drop * scale, z + aheadZ);
    glow.intensity = (inGas ? tube.blaze() : Number(lit)) * power * scale * scale;
    glow.distance = far * scale;
    glow.decay = LIGHT_DECAY.shell;
  };

  const placeStarLabels = () => {
    const { packing, preset, reading } = state;
    const age = reading.burstAge;
    if (shell.root.visible && shown !== 'tube') {
      const at = preset === 'pattern' ? cutStarTop(packing) : cutStarPlace(packing, false);
      const [x, y, z] = turned(at, shell.root.rotation.y);
      const scale = shell.root.scale.x;
      place('stars', plus(shellPlace(), [x * scale, y * scale, z * scale]));
    } else {
      const seen = skyStar(packing, turnNow());
      place('stars', age !== null && age < seen.burn ? starInSky(seen, age) : null);
    }
    const seen = trailStar(packing);
    const drawn = age !== null && age > TRAIL_SHOWS_AT_S;
    const shed = clamp((age ?? 0) - TRAIL_LABEL_LAG_S, 0.05, seen.burn - 0.1);
    place('trail', drawn ? starInSky(seen, shed) : null);
  };

  const refreshLabels = () => {
    const { angle, packing, reading } = state;
    const { radiusShare: left } = reading.burst;
    const spot = shellPlace();
    const [, y] = spot;
    const hasInner = packing === 'double' || packing === 'ring';
    place('casing', casingPlace(shown, packing));
    place('fuse', fusePlace(shown, packing));
    place('burstCharge', chargePlace(packing));
    place('innerStars', hasInner ? cutStarPlace(packing, true) : null);
    place('sheet', sheetPlace(packing, angle));
    const scale = shown === 'ride' ? REAL_SIZE : 1;
    const [ox, oy, oz] = PLACES.outside;
    const outside: Point = [ox * scale, oy * scale, oz * scale];
    place('shell', shown === 'shore' ? spot : plus(spot, outside));
    const beside = clamp(y + TUBE_LABEL.above, TUBE_LABEL.least, TUBE_LABEL.most);
    place('tube', [TUBE_LABEL.x, beside, 0]);
    const isOut = y > TUBE.length + SHELL.radius;
    const gasAt = isOut ? TUBE.length + GAS_LABEL.jet : (y - SHELL.radius) * GAS_LABEL.share;
    place('gas', [GAS_LABEL.side, Math.max(gasAt, GAS_LABEL.least), GAS_LABEL.ahead]);
    placeStarLabels();
    const isFirstLeft = left > CORE_SHARE + FACE_LIFT * 2;
    place('firstColour', isFirstLeft ? [-(left + CORE_SHARE) / 2, 0.06, FACE_LIFT] : null);
    const [cos, sin] = [Math.cos(BURN_LABEL_TURN), Math.sin(BURN_LABEL_TURN)];
    place('burnFront', left > 0 ? [cos * left, sin * left, FACE_LIFT] : null);
  };

  const refresh = () => {
    const set = setOf(shown);
    bench.root.visible = set !== 'sky';
    bench.set(set === 'tube' ? TUBE_FOOT : 0, set === 'bench');
    tube.root.visible = set === 'tube';
    skySet.visible = set === 'sky';
    star.root.visible = shown === 'starPair';
    refreshShell();
    if (set === 'tube') {
      tube.set(state.phase, TUBE.shellStart + state.reading.shell.travel);
    }
    single.visible = shown !== 'finale';
    night.holdMany(shown === 'finale');
    if (finale) finale.root.visible = shown === 'finale';
    if (shown === 'finale') refreshFinale();
    else if (set === 'sky') refreshSky();
    refreshGlow();
    refreshLabels();
  };

  const closeUp: CloseUpSubject = {
    look: () => shellLook,
    showAlone(draw) {
      const others = root.children.filter((part) => part.visible && part !== glow);
      const { visible } = shell.root;
      const { intensity } = glow;
      others.forEach((part) => (part.visible = false));
      shell.root.visible = true;
      shell.root.position.set(HALF_SHELL_MIDDLE * Math.sin(turnNow()) * shares.cut, 0, 0);
      glow.intensity = 0;
      draw();
      glow.intensity = intensity;
      shell.root.position.set(...shellPlace());
      others.forEach((part) => (part.visible = true));
      shell.root.visible = visible;
    },
  };

  crack.root.scale.setScalar(REAL_SIZE);
  wake.root.scale.setScalar(REAL_SIZE);
  single.add(burst.root, smoke.root, climber.points, crack.root, wake.root);
  skySet.add(single, flash.root);
  if (aura) skySet.add(aura);
  root.add(bench.root, shell.root, tube.root, skySet, star.root, glow);
  root.add(anchors.shell, anchors.burst);
  hangLabels();
  refresh();

  return {
    root,
    closeUp,
    setState(next) {
      state = next;
      if (still) settle();
      refresh();
    },
    show(view, area) {
      if (view !== shown) settle();
      shown = view;
      shape = area;
      refresh();
    },
    setFlash(strength) {
      if (strength === flashStrength) return;
      flashStrength = strength;
      refreshFlash();
    },
    update(deltaSeconds) {
      const burning = crack.update(deltaSeconds);
      const goal = wanted(state);
      const moving = EASED.filter((id) => shares[id] !== goal[id]);
      if (moving.length === 0) return burning;
      moving.forEach((id) => {
        const step = deltaSeconds / EASE_S[id];
        shares[id] += clamp(goal[id] - shares[id], -step, step);
      });
      refresh();
      return burning || moving.some((id) => shares[id] !== goal[id]);
    },
    labelAnchors: () => labels,
    anchor: (id) => anchors[id],
    region(id) {
      const [, burstHeight] = burstPlace();
      return regionFromSpec(regionSpec(id, { shell: shellPlace(), burstHeight, shape }));
    },
    warmUp: (compile) => compileHidden(root, (object) => void compile(object)),
    dispose() {
      root.removeFromParent();
      glow.dispose();
      parts.tracker.dispose();
    },
  };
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
    software: resources.software,
    stillness: resources.stillness,
  };
  const bench = buildBench(context);
  yield;
  const shell = buildShell(context);
  yield;
  const tube = buildLaunchTube(context, shell.kraft);
  yield;
  const night = createNight(context);
  const skySet = new Group();
  skySet.add(buildNight(context, night));
  yield;
  const shapesOf = starShapes(context);
  const burst = buildBurst(context, shapesOf);
  const frame = createPictureFrame(burst.bright);
  yield;
  const seen = context.software ? null : frame;
  skySet.add(buildLake(context, night, lampPlaces(), seen), buildShoreline(context));
  yield;
  const crack = buildCrack(context, shell.kraft);
  yield;
  const flash = buildFlash(context);
  const haze = new Vector3();
  const parts: Parts = {
    tracker,
    bench,
    shell,
    tube,
    burst,
    aura: seen && buildAura(context, seen),
    haze,
    smoke: buildSmoke(context, haze),
    flash,
    climber: buildClimber(context),
    crack,
    wake: buildWake(context),
    star: buildCutStar(context),
    skySet,
    night,
    frame,
    makeFinale: () => buildFinaleShow(context, { night, frame, flash, shapesOf }),
  };
  yield;
  return assemble(parts, state, context.stillness);
}
