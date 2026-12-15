import { Color, LatheGeometry, Vector2, Vector3 } from 'three';
import type { IUniform, Mesh } from 'three';
import { clamp } from '@core/math';
import { THEME } from '../../../theme';
import { MOUNT_LOOK } from '../../constants';
import { meshOf } from '../context';
import type { PartContext } from '../context';
import { FLAME_COLOURS, RENDER_ORDER, SHEET } from './constants';
import type { Jet } from './jet';
import { glowMaterial, value } from './materials';
import { SHEET_FRAGMENT, SHEET_VERTEX } from './shaders';

export class Sheet {
  readonly mesh: Mesh;
  private readonly gain = value(0);
  private readonly clip = value<number>(SHEET.unclipped);
  private readonly centre = value(new Vector3());

  constructor(context: PartContext, time: IUniform<number>) {
    const profile = SHEET.profile.map(([radius, height]) => new Vector2(radius, height));
    this.mesh = meshOf(
      context,
      new LatheGeometry(profile, SHEET.segments),
      glowMaterial(
        context,
        {
          uTime: time,
          uGain: this.gain,
          uClip: this.clip,
          uSoft: value(SHEET.edgeSoftness),
          uCentre: this.centre,
          uFlame: value(new Color(THEME.flame)),
          uHot: value(new Color(FLAME_COLOURS.hot)),
        },
        SHEET_VERTEX,
        SHEET_FRAGMENT,
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = RENDER_ORDER.sheet;
    this.mesh.visible = false;
  }

  setState(jet: Jet, burning: boolean): void {
    const depth = jet.reach - jet.gap;
    const contact = burning ? clamp(depth / SHEET.ramp, 0, 1) : 0;
    this.mesh.visible = contact > 0;
    if (!this.mesh.visible) return;
    const [x, y, z] = jet.hit;
    const room = jet.onDeck
      ? MOUNT_LOOK.deckHalf + SHEET.deckSpill - Math.max(Math.abs(x), Math.abs(z))
      : SHEET.maxRadius;
    const radius = clamp(
      SHEET.minRadius + depth * SHEET.growth,
      SHEET.minRadius,
      Math.max(SHEET.minRadius, room),
    );
    this.mesh.position.set(x, y + SHEET.lift, z);
    this.mesh.scale.set(radius, radius * SHEET.height, radius);
    this.centre.value.set(x, y, z);
    this.clip.value = jet.onDeck ? MOUNT_LOOK.deckHalf : SHEET.unclipped;
    this.gain.value = SHEET.gain * contact * Math.min(1, jet.thrust);
  }
}
