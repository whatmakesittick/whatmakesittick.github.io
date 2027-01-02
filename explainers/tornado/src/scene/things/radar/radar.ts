import { BackSide, BoxGeometry, Group, Mesh, ShaderMaterial, Vector2 } from 'three';
import type { BufferGeometry, PerspectiveCamera, WebGLRenderer } from 'three';
import type { AssemblyState } from '../../../ids';
import { RADAR_AREA } from '../../../model';
import { LAYERS } from '../../constants';
import { GLOWING } from '../air/strips';
import type { Thing, ThingContext } from '../thing';
import { RadarBeam } from './beam';
import { RadarScreen } from './screen';
import { LAID_RADAR_FRAGMENT, LAID_RADAR_VERTEX, SLAB_FRAGMENT, SLAB_VERTEX } from './radarShader';

const LAID_ORDER = 1;
const DRAWN_OVER = {
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -4,
} as const;

export class Radar implements Thing {
  readonly root = new Group();
  private readonly screen = new RadarScreen();
  private readonly slab: Mesh<BoxGeometry, ShaderMaterial>;
  private readonly laid: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly beam: RadarBeam;
  private readonly heights = new Vector2(0, 1);
  private readonly spread = { value: 0.001 };
  private readonly size = new Vector2();

  constructor({ shared, land, landAt }: ThingContext) {
    this.root.name = 'radar';
    const uniforms = { ...this.screen.uniforms, uSpread: this.spread };
    this.slab = new Mesh(
      new BoxGeometry(1, 1, 1),
      new ShaderMaterial({
        ...GLOWING,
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
        ...GLOWING,
        ...DRAWN_OVER,
        vertexShader: LAID_RADAR_VERTEX,
        fragmentShader: LAID_RADAR_FRAGMENT,
        uniforms: { ...shared, ...uniforms },
      }),
    );
    this.beam = new RadarBeam(landAt);
    this.slab.renderOrder = LAYERS.marks;
    this.laid.renderOrder = LAID_ORDER;
    [this.slab, this.laid].forEach((mesh) => {
      mesh.frustumCulled = false;
      mesh.raycast = () => undefined;
      mesh.onBeforeRender = (renderer, _scene, camera) =>
        this.fit(renderer, camera as PerspectiveCamera);
    });
    this.root.add(this.slab, this.laid, this.beam.root);
  }

  take({ radar }: AssemblyState): void {
    const isShown = radar.slab || radar.ground;
    this.screen.take(isShown ? radar : null);
    this.slab.visible = radar.slab;
    this.beam.root.visible = radar.slab;
    this.laid.visible = radar.ground;
    if (!radar.slab) return;
    this.heights.set(radar.bottomM, radar.topM);
    const middle = RADAR_AREA.sizeM / 2;
    this.slab.scale.set(RADAR_AREA.sizeM * 1.1, radar.topM - radar.bottomM, RADAR_AREA.sizeM * 1.1);
    this.slab.position.set(RADAR_AREA.west + middle, radar.centreM, RADAR_AREA.north + middle);
    this.beam.aim(radar);
  }

  update(): boolean {
    return this.screen.update();
  }

  dispose(): void {
    this.screen.dispose();
    this.slab.geometry.dispose();
    this.beam.dispose();
    [this.slab, this.laid].forEach(({ material }) => material.dispose());
  }

  private fit(renderer: WebGLRenderer, camera: PerspectiveCamera): void {
    const target = renderer.getRenderTarget();
    if (target) this.size.set(target.width, target.height);
    else renderer.getDrawingBufferSize(this.size);
    this.spread.value = 2 / (camera.projectionMatrix.elements[5] * this.size.y);
  }
}
