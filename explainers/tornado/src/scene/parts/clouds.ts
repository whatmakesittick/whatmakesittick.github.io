import {
  CustomBlending,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type { Camera, IUniform, WebGLRenderer } from 'three';
import { lerp, smoothstep } from '@core/math';
import { TOWER, WIND_ALOFT } from '../../model/layout';
import type { Compiling } from '../linking';
import { LAYERS, towards } from '../constants';
import type { LandUniforms } from '../geometry/prairie';
import { coveringTriangle } from '@core/scene/geometry/fullscreen';
import { RING_SHARE } from '../shaders/fieldShader';
import { LIT_FRAGMENT, LOBES, SHAPE_FRAGMENT } from '../shaders/bakeShader';
import { COVER_VERTEX, NOISE_FRAGMENT } from '../shaders/noiseShader';
import {
  LAID_FRAGMENT,
  LAID_VERTEX,
  MARCH_FRAGMENT,
  RESOLVE_FRAGMENT,
} from '../shaders/marchShader';
import { interiorAt } from './climb';
import { flashAt, flashPlace, rideFlashAt } from './lightning';
import {
  HEAD,
  LOW_TURN_PER_S,
  TURN_PER_S,
  funnelTipM,
  funnelTopM,
  stormRise,
  stormTurn,
  supercellShare,
  wallDropM,
  wallWideM,
} from './skyState';
import type { SkyState } from './skyState';
import { leanOf, stormLobes } from './stormShape';
import { Volume } from './volume';

export type Quality = 'software' | 'small' | 'full';

interface Effort {
  readonly pixels: number;
  readonly stride: number;
  readonly steps: number;
  readonly framesPerPicture: number;
}

export const EFFORTS: Readonly<Record<Quality, readonly Effort[]>> = {
  software: [{ pixels: 64_000, stride: 2, steps: 60, framesPerPicture: 1 }],
  small: [
    { pixels: 420_000, stride: 4, steps: 84, framesPerPicture: 1 },
    { pixels: 260_000, stride: 4, steps: 72, framesPerPicture: 1 },
    { pixels: 160_000, stride: 4, steps: 60, framesPerPicture: 2 },
  ],
  full: [
    { pixels: 1_300_000, stride: 4, steps: 110, framesPerPicture: 1 },
    { pixels: 800_000, stride: 4, steps: 96, framesPerPicture: 1 },
    { pixels: 400_000, stride: 4, steps: 80, framesPerPicture: 1 },
    { pixels: 200_000, stride: 4, steps: 64, framesPerPicture: 2 },
  ],
};

const SIZES = {
  software: { noise: 64, storm: [80, 40, 56], lit: [56, 24, 40] },
  small: { noise: 128, storm: [128, 64, 88], lit: [80, 40, 56] },
  full: { noise: 128, storm: [160, 80, 112], lit: [104, 48, 72] },
} as const;

const SLICES_PER_FRAME = { storm: 28, lit: 9 } as const;
const SETTLED_ROUNDS = 3;
const CEILING_M = 60;
const DAMP_M = 11_000;
const WASHED = 3;
const WIDE = { from: 260, to: 560, clears: 0.5 } as const;
const DAMP_FADE = { from: 5000, to: 11_000 } as const;
const WEDGE = { share: 0.62, freeM: 700 } as const;
const FORMS = {
  cell: {
    rain: [1700, -1900, 9000],
    rainSize: [4200, 3900],
    deck: [1600, -1800],
    deckSize: [4700, 2600, 4500],
  },
  supercell: {
    rain: [8200, -6600, 11_000],
    rainSize: [11_400, 5800],
    deck: [5600, -5000],
    deckSize: [10_200, 3800, 7000],
  },
} as const;
const SPECK_FRAMES = 64;
const LEAST_OPENING = 0.5;
const NEWS = { from: 0.15, to: 0.8, fades: 0.72, least: 0.02 } as const;
const MUCH = { share: 0.25, topM: 1500, anvilM: 6000, wedgeM: 800 } as const;
const RIMS = { usual: [7000, 27_000], gathered: [3200, 12_500] } as const;
const BREAK = { shutM: -150, openM: 330, atShare: 0.4 } as const;
const THREAD = { from: 12_000, to: 22_000, pixels: 2.5 } as const;
const SHAPING = [
  'uLobes',
  'uTower',
  'uUp',
  'uAnvil',
  'uRain',
  'uRainSize',
  'uDeck',
  'uDeckSize',
  'uSlot',
  'uForm',
  'uCurtain',
  'uGathered',
  'uSun',
  'uWall',
  'uAxis',
  'uThin',
] as const;
type Baked = 'storm' | 'lit';
const FLASH = {
  inside: { strength: 1.1, wideM: 110, outM: 75, fromM: 130, highM: 380 },
  ride: { strength: 2.4, wideM: 1100, outM: 420, fromM: 700, highM: 2600 },
  tower: { strength: 1.7, wideM: 1700, outM: 2300, fromM: 2200, highM: 5200 },
} as const;

const STEPS = { heightM: 25, baseM: 5, share: 0.02, glass: 0.01, wedgeM: 10, sunDeg: 0.5 } as const;
const SPIN_SHARE = 0.55;
const LEAST_SPIN_M = 60;

type Held = number | Vector2 | Vector3 | Vector4 | readonly Vector4[];

function copied(value: Held): Held {
  if (typeof value === 'number') return value;
  return Array.isArray(value)
    ? value.map((each: Vector4) => each.clone())
    : (value as Vector4).clone();
}

function inSteps(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function evened({ storm, sun, ...rest }: SkyState): SkyState {
  return {
    ...rest,
    storm: {
      ...storm,
      topM: inSteps(storm.topM, STEPS.heightM),
      baseM: inSteps(storm.baseM, STEPS.baseM),
      rain: inSteps(storm.rain, STEPS.share),
      veil: inSteps(storm.veil, STEPS.share),
      curtain: inSteps(storm.curtain, STEPS.share),
      gathered: inSteps(storm.gathered, STEPS.share),
      glass: inSteps(storm.glass, STEPS.glass),
    },
    sun: {
      azimuthDeg: inSteps(sun.azimuthDeg, STEPS.sunDeg),
      elevationDeg: inSteps(sun.elevationDeg, STEPS.sunDeg),
    },
  };
}

function bakedShape(state: SkyState): string {
  const storm = { ...state.storm, flashes: 0, glass: 0, clearing: 0 };
  return [...Object.values(storm), wedgeM(state)].join();
}

function bakedLight({ sun }: SkyState, glassAhead: number): string {
  return [glassAhead, sun.azimuthDeg, sun.elevationDeg].join();
}

function wedgeM({ funnel }: SkyState): number {
  const wedge = Math.max(0, funnel.topWideM * WEDGE.share - WEDGE.freeM);
  return inSteps(wedge, STEPS.wedgeM);
}

function dampShareAt({ x, y, z }: Vector3): number {
  const away = Math.hypot(x - HEAD[0], z - HEAD[1]);
  return (1 - smoothstep(away, DAMP_FADE.from, DAMP_FADE.to)) * (1 - smoothstep(y, 700, 2400));
}

function scatteredOrder(stride: number): readonly (readonly [number, number])[] {
  const cells = Array.from({ length: stride * stride }, (_, index) => index);
  const rank = (index: number) => {
    let order = 0;
    for (let bit = 1, x = index % stride, y = Math.floor(index / stride); bit < stride; bit *= 2) {
      order = order * 4 + ((x & 1) ^ (y & 1) ? 2 : 0) + (y & 1);
      x >>= 1;
      y >>= 1;
    }
    return order;
  };
  return cells
    .sort((a, b) => rank(a) - rank(b))
    .map((index) => [index % stride, Math.floor(index / stride)] as const);
}

const plain = { depthTest: false, depthWrite: false, toneMapped: false } as const;

function picture(): WebGLRenderTarget {
  const target = new WebGLRenderTarget(1, 1, {
    count: 2,
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
  target.textures[1].minFilter = NearestFilter;
  target.textures[1].magFilter = NearestFilter;
  return target;
}

export interface CloudsReading {
  readonly picture: number;
  readonly settled: boolean;
  readonly rays: number;
}

export class Clouds {
  readonly mesh: Mesh;
  readonly shared: Record<string, IUniform>;
  private readonly geometry = coveringTriangle();
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly noise: Volume;
  private readonly storm: Volume;
  private readonly lit: Volume;
  private readonly fresh = picture();
  private readonly memories = [picture(), picture()];
  private readonly march: ShaderMaterial;
  private readonly resolve: ShaderMaterial;
  private readonly laid: ShaderMaterial;
  private readonly sheet: Mesh;
  private readonly scene = new Scene();
  private readonly efforts: readonly Effort[];
  private readonly order = new Map<number, readonly (readonly [number, number])[]>();
  private readonly uniforms;
  private readonly held: Record<string, IUniform>;
  private readonly size = new Vector2();
  private readonly world = new Matrix4();
  private readonly lens = new Matrix4();
  private shown: SkyState | null = null;
  private light = '';
  private changed = false;
  private shape: readonly number[] = [];
  private stale: Baked | null = 'storm';
  private baking: Baked | null = null;
  private hasBaked = false;
  private level = 0;
  private count = 0;
  private frames = 0;
  private printed = 0;
  private seconds = 0;
  private stormSeconds = 0;
  private drawnSeconds = 0;
  private drawnStormSeconds = 0;
  private rideSeconds: number | null = null;
  private context: WebGLRenderer['properties'] | null = null;

  constructor(quality: Quality, state: SkyState, land: LandUniforms) {
    this.efforts = EFFORTS[quality];
    const sizes = SIZES[quality];
    const lobes = Array.from({ length: LOBES }, () => new Vector4());
    const u = {
      ...land,
      uNoise: { value: null as unknown },
      uStorm: { value: null as unknown },
      uLit: { value: null as unknown },
      uLobes: { value: lobes },
      uTower: { value: new Vector4(...TOWER.at, ...WIND_ALOFT) },
      uUp: { value: new Vector4() },
      uAnvil: { value: new Vector4() },
      uRain: { value: new Vector4() },
      uRainSize: { value: new Vector4(0, 0, 500, -900) },
      uDeck: { value: new Vector4() },
      uDeckSize: { value: new Vector4() },
      uSlot: { value: new Vector4(-1380, 960, 760, 4200) },
      uForm: { value: new Vector4(1, 0, 0, 1) },
      uThin: { value: 1 },
      uCurtain: { value: 0 },
      uGathered: { value: 0 },
      uRims: { value: new Vector2(...RIMS.usual) },
      uBreak: { value: new Vector2(0, BREAK.shutM) },
      uLeastWide: { value: 0 },
      uThread: { value: 0 },
      uClearing: { value: 0 },
      uGlass: { value: 0 },
      uCore: { value: 0.5 },
      uSun: { value: new Vector3() },
      uFunnel: { value: new Vector4() },
      uAxis: { value: new Vector4() },
      uBend: { value: new Vector4() },
      uWhirl: { value: new Vector4() },
      uDust: { value: new Vector4() },
      uWall: { value: new Vector4() },
      uCeiling: { value: new Vector2(2600, 1.25) },
      uShaft: { value: new Vector2() },
      uTime: { value: 0 },
      uStormTime: { value: 0 },
      uSpin: { value: 0 },
      uBody: { value: 1 },
      uTurn: { value: 0 },
      uLowTurn: { value: 0 },
      uMeso: { value: LOW_TURN_PER_S },
      uTowerTurn: { value: TURN_PER_S },
      uRise: { value: 0 },
      uWetness: { value: 1 },
      uRays: { value: new Matrix4() },
      uLens: { value: new Matrix4() },
      uDrawn: { value: new Matrix4() },
      uEye: { value: new Vector3() },
      uAhead: { value: new Vector3() },
      uWhole: { value: new Vector2(1, 1) },
      uOffset: { value: new Vector2() },
      uStride: { value: 4 },
      uSpread: { value: 0.001 },
      uFrame: { value: 0 },
      uSteps: { value: this.efforts[0].steps },
      uCount: { value: 0 },
      uNews: { value: 0 },
      uPassed: { value: 0 },
      uStormPassed: { value: 0 },
      uMoved: { value: 0 },
      uShifted: { value: 0 },
      uNew: { value: this.fresh.textures[0] },
      uNewFar: { value: this.fresh.textures[1] },
      uOld: { value: null as unknown },
      uOldFar: { value: null as unknown },
      uAmount: { value: 1 },
      uProbe: { value: 0 },
      uDamp: { value: new Vector2() },
      uFlash: { value: new Vector4(0, 900, 0, 0) },
      uFlashWide: { value: 300 },
      uInside: { value: 0 },
    };
    this.uniforms = u;
    this.held = Object.fromEntries(SHAPING.map((name) => [name, { value: copied(u[name].value) }]));
    this.held.uStorm = { value: null };
    this.noise = new Volume(this.geometry, {
      size: [sizes.noise, sizes.noise, sizes.noise],
      fragmentShader: NOISE_FRAGMENT,
      uniforms: {},
      tiled: true,
    });
    this.storm = new Volume(this.geometry, {
      size: sizes.storm,
      fragmentShader: SHAPE_FRAGMENT,
      uniforms: this.held,
      paired: true,
    });
    this.lit = new Volume(this.geometry, {
      size: sizes.lit,
      fragmentShader: LIT_FRAGMENT,
      uniforms: this.held,
      paired: true,
    });
    u.uNoise.value = this.noise.texture;
    this.march = new ShaderMaterial({
      ...plain,
      glslVersion: GLSL3,
      vertexShader: COVER_VERTEX,
      fragmentShader: MARCH_FRAGMENT,
      uniforms: u,
    });
    this.resolve = new ShaderMaterial({
      ...plain,
      glslVersion: GLSL3,
      vertexShader: COVER_VERTEX,
      fragmentShader: RESOLVE_FRAGMENT,
      uniforms: u,
    });
    this.laid = new ShaderMaterial({
      vertexShader: LAID_VERTEX,
      fragmentShader: LAID_FRAGMENT,
      uniforms: u,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    this.sheet = new Mesh(this.geometry, this.march);
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
    this.shared = {
      ...land,
      uSun: u.uSun,
      uGlass: u.uGlass,
      uClearing: u.uClearing,
      uStormTime: u.uStormTime,
      uDamp: u.uDamp,
      uNoise: u.uNoise,
      uLit: u.uLit,
      uStorm: u.uStorm,
      uTime: u.uTime,
      uAxis: u.uAxis,
      uWhirl: u.uWhirl,
      uFunnel: u.uFunnel,
      uDust: u.uDust,
      uBend: u.uBend,
      uBreak: u.uBreak,
      uLeastWide: u.uLeastWide,
      uGathered: u.uGathered,
      uOld: u.uOld,
      uOldFar: u.uOldFar,
    };
    this.mesh = new Mesh(this.geometry, this.laid);
    this.mesh.name = 'clouds';
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
    this.mesh.renderOrder = LAYERS.cloud;
    this.mesh.onBeforeRender = (renderer, _scene, camera) => this.draw(renderer, camera);
    this.take(state);
  }

  take(wanted: SkyState, glassAhead = wanted.storm.glass): void {
    const state = evened(wanted);
    const { storm, funnel, dust, sun } = state;
    const { uniforms: u } = this;
    const turning = supercellShare(storm);
    const shaped = (form: 'rain' | 'rainSize' | 'deck' | 'deckSize') =>
      FORMS.cell[form].map((from, at) => lerp(from, FORMS.supercell[form][at], turning));
    const wedge = wedgeM(state);
    const [rainX, rainZ, rainTop] = shaped('rain');
    const [rainWide, rainDeep] = shaped('rainSize');
    const [deckX, deckZ] = shaped('deck');
    const [deckWide, deckHigh, deckDeep] = shaped('deckSize');
    stormLobes(storm).forEach((lobe, index) => u.uLobes.value[index].set(...lobe));
    u.uUp.value.set(storm.baseM, storm.topM, leanOf(storm), TOWER.radiusM * lerp(0.8, 1, turning));
    u.uAnvil.value.set(storm.topM, storm.anvilM, 9400, 2500);
    u.uForm.value.set(turning, wedge, storm.veil * turning, storm.slot * turning);
    u.uRain.value.set(rainX, rainZ, rainTop, storm.rain);
    u.uRainSize.value.setX(rainWide).setY(rainDeep);
    u.uDeck.value.set(deckX - wedge * 0.5, deckZ + wedge * 0.5, 0, 0);
    u.uDeckSize.value.set(deckWide + wedge, deckHigh, deckDeep + wedge, 0);
    u.uWall.value.set(wallWideM(state), wallDropM(state), 0, 0);
    u.uFunnel.value.set(
      funnel.footWideM / 2,
      funnel.topWideM / 2,
      funnelTipM(state),
      funnelTopM(state),
    );
    u.uAxis.value.set(...funnel.foot, ...HEAD);
    u.uBend.value.set(...funnel.bend, funnel.rope, funnel.torn);
    u.uWhirl.value.set(funnel.split, funnel.ringWideM / 2, funnel.windMs, 0);
    u.uBody.value = funnel.body;
    u.uSun.value.set(...towards(sun.azimuthDeg, sun.elevationDeg));
    u.uGlass.value = storm.glass;
    u.uCurtain.value = storm.curtain;
    u.uGathered.value = storm.gathered;
    u.uRims.value.set(
      lerp(RIMS.usual[0], RIMS.gathered[0], storm.gathered),
      lerp(RIMS.usual[1], RIMS.gathered[1], storm.gathered),
    );
    u.uBreak.value.set(
      funnelTopM(state) * BREAK.atShare,
      lerp(BREAK.shutM, BREAK.openM, funnel.broken),
    );
    u.uClearing.value = storm.clearing;
    u.uThin.value = (1 - glassAhead) ** 3;
    u.uDust.value.set(dust.amount, dust.wideM / 2, dust.highM, 0);
    const isReshaped = !this.shown || bakedShape(this.shown) !== bakedShape(state);
    const light = bakedLight(state, glassAhead);
    const isRelit = light !== this.light;
    if (isReshaped) this.stale = 'storm';
    else if (isRelit) this.stale ??= 'lit';
    this.shown = state;
    this.light = light;
    this.changed = true;
  }

  update(stormSeconds: number, seconds: number): void {
    const { uniforms: u } = this;
    this.stormSeconds += stormSeconds;
    this.seconds += seconds;
    u.uTime.value = this.seconds;
    u.uStormTime.value = this.stormSeconds;
    u.uTurn.value = stormTurn(this.stormSeconds);
    u.uLowTurn.value = this.stormSeconds * LOW_TURN_PER_S;
    u.uRise.value = stormRise(this.stormSeconds);
    const ringM = Math.max(u.uFunnel.value.x * RING_SHARE, LEAST_SPIN_M);
    u.uSpin.value += (seconds * u.uWhirl.value.z * SPIN_SHARE) / ringM;
  }

  ride(seconds: number | null): void {
    this.rideSeconds = seconds;
  }

  get picture(): WebGLRenderTarget {
    return this.fresh;
  }

  get turned(): number {
    return this.uniforms.uSpin.value;
  }

  get isUnfinished(): boolean {
    return this.context !== null && !this.isSettled;
  }

  get isSettled(): boolean {
    const { stride } = this.efforts[this.level];
    return (
      !this.changed && !this.stale && !this.baking && this.count >= SETTLED_ROUNDS * stride * stride
    );
  }

  get reading(): CloudsReading {
    return {
      picture: this.count,
      settled: this.isSettled,
      rays: this.fresh.width * this.fresh.height,
    };
  }

  simplify(): boolean {
    return this.goTo(this.level + 1);
  }

  enrich(): boolean {
    return this.goTo(this.level - 1);
  }

  compiling(renderer: WebGLRenderer): readonly Compiling[] {
    const volumes = [this.noise, this.storm, this.lit].map(
      (volume) => () => volume.compile(renderer),
    );
    const passes = [this.march, this.resolve].map((material) => () => {
      const before = renderer.getRenderTarget();
      this.sheet.material = material;
      renderer.setRenderTarget(this.fresh);
      const compiled = renderer.compileAsync(this.scene, this.flat);
      renderer.setRenderTarget(before);
      return compiled;
    });
    return [...volumes, ...passes];
  }

  forget(): void {
    this.context = null;
  }

  dispose(): void {
    [this.noise, this.storm, this.lit].forEach((volume) => volume.dispose());
    [this.fresh, ...this.memories].forEach((target) => target.dispose());
    [this.march, this.resolve, this.laid].forEach((material) => material.dispose());
    this.geometry.dispose();
  }

  private goTo(level: number): boolean {
    if (!this.efforts[level]) return false;
    this.level = level;
    this.uniforms.uSteps.value = this.efforts[level].steps;
    this.count = 0;
    return true;
  }

  private draw(renderer: WebGLRenderer, camera: Camera): void {
    const shown = renderer.getRenderTarget();
    const { autoClear } = renderer;
    renderer.autoClear = false;
    if (this.context !== renderer.properties) {
      this.context = renderer.properties;
      this.noise.restart();
      this.stale = 'storm';
      this.baking = null;
      this.hasBaked = false;
      this.count = 0;
    }
    this.fit(renderer, shown);
    this.bake(renderer);
    this.frames += 1;
    if (this.isDue()) this.expose(renderer, camera);
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(shown);
  }

  private bake(renderer: WebGLRenderer): void {
    if (!this.noise.isDone) this.noise.draw(renderer, Infinity);
    if (!this.baking && this.stale) this.startBaking(this.stale);
    if (!this.baking) return;
    const at = (slices: number) => (this.hasBaked ? slices : Infinity);
    if (!this.storm.isDone) this.storm.draw(renderer, at(SLICES_PER_FRAME.storm));
    else this.lit.draw(renderer, at(SLICES_PER_FRAME.lit));
    if (!this.hasBaked) this.lit.draw(renderer, Infinity);
    if (!this.lit.isDone) return;
    const { uniforms: u } = this;
    if (this.baking === 'storm') {
      this.storm.show();
      this.tellNews();
    }
    this.lit.show();
    u.uStorm.value = this.storm.texture;
    u.uLit.value = this.lit.texture;
    this.baking = null;
    this.hasBaked = true;
    this.changed = true;
  }

  private tellNews(): void {
    const { uForm, uUp, uAnvil } = this.held;
    const form = uForm.value as Vector4;
    const shape = [
      form.x / MUCH.share,
      (uUp.value as Vector4).y / MUCH.topM,
      (uAnvil.value as Vector4).y / MUCH.anvilM,
      form.y / MUCH.wedgeM,
    ];
    const change = Math.max(...shape.map((now, at) => Math.abs(now - (this.shape[at] ?? now))));
    this.uniforms.uNews.value = Math.max(
      this.uniforms.uNews.value,
      smoothstep(change, NEWS.from, NEWS.to),
    );
    this.shape = shape;
  }

  private startBaking(baked: Baked): void {
    const { uniforms: u, held } = this;
    SHAPING.forEach((name) => {
      held[name].value = copied(u[name].value);
    });
    if (baked === 'storm') this.storm.restart();
    this.lit.restart();
    held.uStorm.value = baked === 'storm' ? this.storm.baked : this.storm.texture;
    this.baking = baked;
    this.stale = null;
  }

  private isDue(): boolean {
    return this.frames >= this.efforts[this.level].framesPerPicture;
  }

  private fit(renderer: WebGLRenderer, shown: WebGLRenderTarget | null): void {
    const { size } = this;
    if (shown) size.set(shown.width, shown.height);
    else renderer.getDrawingBufferSize(size);
    const { pixels, stride } = this.efforts[this.level];
    const share = Math.min(1, Math.sqrt(pixels / (size.x * size.y)));
    const cells = (length: number) => Math.max(1, Math.round((length * share) / stride));
    const [x, y] = [cells(size.x), cells(size.y)];
    if (this.fresh.width === x && this.fresh.height === y) return;
    this.fresh.setSize(x, y);
    this.memories.forEach((memory) => memory.setSize(x * stride, y * stride));
    this.uniforms.uWhole.value.set(x * stride, y * stride);
    this.count = 0;
  }

  private expose(renderer: WebGLRenderer, camera: Camera): void {
    const { uniforms: u, memories } = this;
    const { stride } = this.efforts[this.level];
    const order = this.orderOf(stride);
    const shifted =
      !this.world.equals(camera.matrixWorld) || !this.lens.equals(camera.projectionMatrix);
    const moved = this.changed || shifted;
    this.changed = false;
    u.uDrawn.value.multiplyMatrices(this.lens, this.world.clone().invert());
    this.world.copy(camera.matrixWorld);
    this.lens.copy(camera.projectionMatrix);
    const turn = new Matrix4().extractRotation(this.world);
    u.uRays.value.multiplyMatrices(turn, camera.projectionMatrixInverse);
    u.uLens.value.copy(camera.projectionMatrix);
    u.uEye.value.setFromMatrixPosition(this.world);
    u.uAhead.value.set(0, 0, -1).applyMatrix4(turn);
    this.lookInside(u.uEye.value);
    this.flash();
    const damp = dampShareAt(u.uEye.value);
    const wide = WIDE.clears * smoothstep(u.uFunnel.value.x, WIDE.from, WIDE.to);
    const washed = Math.max(u.uCurtain.value, u.uClearing.value, u.uGlass.value, wide);
    u.uDamp.value.set(damp / (DAMP_M * (1 + WASHED * washed)), damp);
    u.uSpread.value = 2 / (camera.projectionMatrix.elements[5] * u.uWhole.value.y);
    const away = Math.hypot(u.uEye.value.x - HEAD[0], u.uEye.value.z - HEAD[1]);
    u.uThread.value = smoothstep(away, THREAD.from, THREAD.to);
    u.uLeastWide.value = u.uThread.value * away * u.uSpread.value * THREAD.pixels;
    u.uStride.value = stride;
    u.uOffset.value.set(...order[this.printed % order.length]);
    u.uFrame.value = this.printed % SPECK_FRAMES;
    this.printed += 1;
    u.uMoved.value = moved ? 1 : 0;
    u.uShifted.value = shifted ? 1 : 0;
    u.uPassed.value = this.seconds - this.drawnSeconds;
    u.uStormPassed.value = this.stormSeconds - this.drawnStormSeconds;
    if (moved || u.uPassed.value > 0) this.count = Math.min(this.count, order.length);
    this.drawnSeconds = this.seconds;
    this.drawnStormSeconds = this.stormSeconds;
    u.uCount.value = this.count;
    this.frames = 0;
    this.print(renderer, this.march, this.fresh);
    memories.reverse();
    const [next, before] = memories;
    [u.uOld.value, u.uOldFar.value] = before.textures;
    this.print(renderer, this.resolve, next);
    [u.uOld.value, u.uOldFar.value] = next.textures;
    this.count += 1;
    u.uNews.value *= u.uNews.value > NEWS.least ? NEWS.fades : 0;
  }

  private flash(): void {
    const { uFlash, uFlashWide, uInside, uEye } = this.uniforms;
    const { x, y, z } = uEye.value;
    const inRide = this.rideSeconds !== null;
    const flash = this.rideSeconds === null ? flashAt(this.seconds) : rideFlashAt(this.rideSeconds);
    const outside = uInside.value ? FLASH.inside : FLASH.tower;
    const form = inRide ? FLASH.ride : outside;
    const [fromX, fromZ] = uInside.value ? [x, z] : TOWER.at;
    const from = [fromX, form.fromM + (inRide ? y : 0), fromZ] as const;
    const share = this.shown?.storm.flashes ?? 0;
    const place = flashPlace(flash, from, form.outM, form.highM);
    uFlash.value.set(...place, flash.strength * form.strength * share);
    uFlashWide.value = form.wideM;
  }

  private lookInside({ x, y, z }: Vector3): void {
    const { uInside, uCeiling, uShaft, uCore } = this.uniforms;
    const room = this.shown && interiorAt([x, y, z], this.shown);
    uInside.value = room ? 1 : 0;
    const hollow = this.shown?.funnel.hollow ?? 0;
    uCore.value = room ? Math.max(hollow, LEAST_OPENING) : hollow;
    const baseM = this.shown?.storm.baseM ?? 0;
    uCeiling.value.set(room?.ceilingM ?? baseM + CEILING_M, room?.light ?? 1);
    uShaft.value.set(...(room?.shift ?? [0, 0]));
  }

  private print(renderer: WebGLRenderer, material: ShaderMaterial, to: WebGLRenderTarget): void {
    this.sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(this.scene, this.flat);
  }

  private orderOf(stride: number): readonly (readonly [number, number])[] {
    const known = this.order.get(stride) ?? scatteredOrder(stride);
    this.order.set(stride, known);
    return known;
  }
}
