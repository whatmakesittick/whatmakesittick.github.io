import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector2,
} from 'three';
import type { PerspectiveCamera, WebGLRenderer } from 'three';
import type { AssemblyState, BeamReading } from '../../../ids';
import { HEAD, RADAR_AREA, RADAR_BEARING_DEG, beamAt, towardsBearing } from '../../../model';
import { LAYERS } from '../../constants';
import type { Thing, ThingContext } from '../thing';
import { RadarScreen } from './screen';
import {
  BEAM_FRAGMENT,
  BEAM_VERTEX,
  LAID_RADAR_FRAGMENT,
  LAID_RADAR_VERTEX,
  SLAB_FRAGMENT,
  SLAB_VERTEX,
} from './radarShader';

const PREMULTIPLIED = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;
const BEAM = { steps: 40, halfM: 17_000, endsShortM: 15_000 } as const;
const SHEETS = 2;
const METRES_PER_KM = 1000;
const LAID_ORDER = 1;
const DRAWN_OVER = {
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -4,
} as const;

export interface RadarContext extends ThingContext {
  readonly land: BufferGeometry;
}

export class Radar implements Thing {
  readonly root = new Group();
  private readonly screen = new RadarScreen();
  private readonly slab: Mesh<BoxGeometry, ShaderMaterial>;
  private readonly laid: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly beam: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly heights = new Vector2(0, 1);
  private readonly spread = { value: 0.001 };
  private readonly size = new Vector2();
  private readonly landAt: ThingContext['landAt'];
  private beamKm = 0;

  constructor({ shared, land, landAt }: RadarContext) {
    this.landAt = landAt;
    this.root.name = 'radar';
    const uniforms = { ...this.screen.uniforms, uSpread: this.spread };
    this.slab = new Mesh(
      new BoxGeometry(1, 1, 1),
      new ShaderMaterial({
        ...PREMULTIPLIED,
        vertexShader: SLAB_VERTEX,
        fragmentShader: SLAB_FRAGMENT,
        uniforms: { ...uniforms, uHeights: { value: this.heights } },
        side: BackSide,
        depthTest: false,
      }),
    );
    this.laid = new Mesh(
      land,
      new ShaderMaterial({
        ...PREMULTIPLIED,
        ...DRAWN_OVER,
        vertexShader: LAID_RADAR_VERTEX,
        fragmentShader: LAID_RADAR_FRAGMENT,
        uniforms: { ...shared, ...uniforms },
      }),
    );
    this.beam = new Mesh(
      beamGeometry(),
      new ShaderMaterial({
        ...PREMULTIPLIED,
        vertexShader: BEAM_VERTEX,
        fragmentShader: BEAM_FRAGMENT,
        uniforms: { uSpread: this.spread },
        side: DoubleSide,
      }),
    );
    this.slab.renderOrder = LAYERS.marks;
    this.beam.renderOrder = LAYERS.streams;
    this.laid.renderOrder = LAID_ORDER;
    [this.slab, this.laid, this.beam].forEach((mesh) => {
      mesh.frustumCulled = false;
      mesh.raycast = () => undefined;
      mesh.onBeforeRender = (renderer, _scene, camera) =>
        this.fit(renderer, camera as PerspectiveCamera);
    });
    this.root.add(this.slab, this.laid, this.beam);
  }

  take({ radar }: AssemblyState): void {
    const isShown = radar.slab || radar.ground;
    this.screen.take(isShown ? radar : null);
    this.slab.visible = radar.slab;
    this.beam.visible = radar.slab;
    this.laid.visible = radar.ground;
    if (!radar.slab) return;
    this.heights.set(radar.bottomM, radar.topM);
    const middle = RADAR_AREA.sizeM / 2;
    this.slab.scale.set(RADAR_AREA.sizeM * 1.1, radar.topM - radar.bottomM, RADAR_AREA.sizeM * 1.1);
    this.slab.position.set(RADAR_AREA.west + middle, radar.centreM, RADAR_AREA.north + middle);
    if (radar.distanceKm !== this.beamKm) this.aim(radar);
  }

  update(): boolean {
    return this.screen.update();
  }

  dispose(): void {
    this.screen.dispose();
    this.slab.geometry.dispose();
    this.beam.geometry.dispose();
    [this.slab, this.laid, this.beam].forEach(({ material }) => material.dispose());
  }

  private aim({ distanceKm }: BeamReading): void {
    this.beamKm = distanceKm;
    const [east, south] = towardsBearing(RADAR_BEARING_DEG);
    const far = distanceKm * METRES_PER_KM;
    const from = [HEAD[0] - east * far, HEAD[1] - south * far] as const;
    const ground = this.landAt(...from);
    const places = this.beam.geometry.getAttribute('position') as BufferAttribute;
    const end = Math.max(far - BEAM.endsShortM, far * 0.3);
    for (let step = 0; step <= BEAM.steps; step += 1) {
      const away = (end * step) / BEAM.steps;
      const { bottomM, topM } = heightsOn(away);
      const half = (BEAM.halfM * away) / far;
      const [x, z] = [from[0] + east * away, from[1] + south * away];
      const lift = ground * (1 - away / far);
      [bottomM, topM].forEach((heightM, sheet) =>
        [-1, 1].forEach((side, n) =>
          places.setXYZ(
            (step * SHEETS + sheet) * 2 + n,
            x - south * half * side,
            heightM + lift,
            z + east * half * side,
          ),
        ),
      );
    }
    places.needsUpdate = true;
  }

  private fit(renderer: WebGLRenderer, camera: PerspectiveCamera): void {
    const target = renderer.getRenderTarget();
    if (target) this.size.set(target.width, target.height);
    else renderer.getDrawingBufferSize(this.size);
    this.spread.value = 2 / (camera.projectionMatrix.elements[5] * this.size.y);
  }
}

function heightsOn(awayM: number): Pick<BeamReading, 'bottomM' | 'topM'> {
  const km = awayM / METRES_PER_KM;
  const least = 20;
  const beam = beamAt(Math.max(km, least));
  const share = Math.min(1, km / least);
  return { bottomM: beam.bottomM * share, topM: beam.topM * share };
}

function beamGeometry(): BufferGeometry {
  const points = (BEAM.steps + 1) * SHEETS * 2;
  const spots = new Float32Array(points * 2);
  const faces: number[] = [];
  for (let step = 0; step <= BEAM.steps; step += 1)
    for (let sheet = 0; sheet < SHEETS; sheet += 1) {
      const first = (step * SHEETS + sheet) * 2;
      spots.set([step / BEAM.steps, -1, step / BEAM.steps, 1], first * 2);
      const next = first + SHEETS * 2;
      if (step < BEAM.steps) faces.push(first, first + 1, next, next, first + 1, next + 1);
    }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(points * 3), 3))
    .setAttribute('aAt', new BufferAttribute(spots, 2))
    .setIndex(faces);
}
