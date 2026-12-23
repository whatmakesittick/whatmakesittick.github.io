import { AdditiveBlending, Group, Mesh, Sprite, SpriteMaterial } from 'three';
import { registered } from '@core/scene/meshes';
import type { PartContext } from '../context';
import type { WaterLight } from '../sea/waterLight';
import { buildSquidGeometry } from './squidGeometry';
import { SquidMaterial } from './squidMaterial';

const HALO = {
  color: '#9fdcff',
  sizeM: 3.2,
  centreX: 0.1,
  restOpacity: 0.22,
  flashOpacity: 0.55,
  order: 11,
} as const;

export class Squid {
  readonly root = new Group();
  private readonly material: SquidMaterial;
  private readonly halo: Sprite;

  constructor(context: PartContext, light: WaterLight) {
    this.material = registered(context, 'squid', new SquidMaterial(light.uniforms));
    const mesh = new Mesh(context.tracker.track(buildSquidGeometry()), this.material);
    mesh.name = 'squid';
    const haloMaterial = registered(
      context,
      'squid',
      new SpriteMaterial({
        map: context.textures.glow,
        color: HALO.color,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.halo = new Sprite(haloMaterial);
    this.halo.name = 'squidHalo';
    this.halo.scale.setScalar(HALO.sizeM);
    this.halo.position.x = HALO.centreX;
    this.halo.renderOrder = HALO.order;
    this.root.add(mesh, this.halo);
  }

  setTime(seconds: number): void {
    this.material.setTime(seconds);
  }

  setLook(presence: number, flash: number): void {
    this.material.setLook(presence, flash);
    const glow = presence * (HALO.restOpacity + HALO.flashOpacity * flash);
    this.halo.material.opacity = glow;
    this.halo.visible = glow > 0;
  }
}
