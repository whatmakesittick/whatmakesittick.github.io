import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from 'three';
import type { IUniform, Vector3 } from 'three';
import { clamp, smoothstep, toRadians } from '@core/math';
import { registered } from '@core/scene/meshes';
import type { FlightReading } from '../../../ids';
import { TIP_POD } from '../../../model/layout';
import { CG_ABOVE_WHEELS_M, PROPELLER_RADIUS_M } from '../../../model/scale';
import { WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import type { DiscFrame, EffectSources } from '../types';
import { RENDER_ORDER, SHADOW } from './constants';
import type { EffectsPalette } from './palette';
import { SHADOW_FRAGMENT, SHADOW_VERTEX } from './shadowShader';

const PODS = 6;
const POD_TAIL_M = 1.1;
const BLUR_RPM = { from: 320, to: 520 } as const;
const DISC_SHADE = { blurred: 0.26, blades: 0.1 } as const;
const SOFT = { base: 0.12, perMetre: 0.06 } as const;
const AMBIENT_GROWTH = 0.035;
const AMBIENT_QUAD = 20;
const CORNERS = [
  [0, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;
const RIGHT_ANGLE = Math.PI / 2;
const SHADOW_COLOUR = '#05070b';

export interface ShadowCast {
  readonly offset: [number, number];
  sun: number;
}

export function emptyCast(): ShadowCast {
  return { offset: [0, 0], sun: 0 };
}

export function shadowCast(sun: Vector3, height: number, target = emptyCast()): ShadowCast {
  const elevation = Math.asin(clamp(sun.y, -1, 1));
  const minimum = toRadians(SHADOW.minSunElevationDeg);
  target.offset[0] = 0;
  target.offset[1] = 0;
  target.sun = 0;
  if (elevation < minimum) return target;
  const level = Math.max(Math.hypot(sun.x, sun.z), 1e-6);
  const reach = height / Math.tan(elevation);
  target.offset[0] = (-sun.x / level) * reach;
  target.offset[1] = (-sun.z / level) * reach;
  target.sun = smoothstep(elevation, minimum, minimum * 2);
  return target;
}

export class AircraftShadow {
  readonly mesh: Mesh;
  private readonly uniforms: Record<string, IUniform>;
  private readonly pods = Array.from({ length: PODS }, () => new Vector4());
  private readonly radii = Array.from({ length: PODS }, () => TIP_POD.radius);
  private readonly discs = Array.from({ length: PODS }, () => new Vector4());
  private readonly cast = emptyCast();
  private strength = 0;

  constructor(context: PartContext) {
    this.uniforms = {
      uAircraft: { value: new Vector2() },
      uOffset: { value: new Vector2() },
      uSoft: { value: SOFT.base },
      uSunOpacity: { value: 0 },
      uAmbientOpacity: { value: 0 },
      uAmbientScale: { value: 1 },
      uContact: { value: 0 },
      uPods: { value: this.pods },
      uPodRadius: { value: this.radii },
      uDiscs: { value: this.discs },
      uColor: { value: new Color(SHADOW_COLOUR) },
    };
    const material = registered(
      context,
      WORLD_GROUP,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: SHADOW_VERTEX,
        fragmentShader: SHADOW_FRAGMENT,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
    );
    const geometry = context.tracker.track(new PlaneGeometry(1, 1).rotateX(-RIGHT_ANGLE));
    this.mesh = new Mesh(geometry, material);
    this.mesh.renderOrder = RENDER_ORDER.shadow;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  restyle(palette: EffectsPalette): void {
    this.strength = palette.shadow;
  }

  update(
    flight: FlightReading,
    discs: readonly DiscFrame[],
    sources: EffectSources,
    spin: number,
  ): void {
    const x = flight.worldX;
    const ground = sources.groundHeightAt(x, 0);
    const height = flight.worldY - ground;
    const fade = 1 - smoothstep(height, SHADOW.maxHeightM * 0.6, SHADOW.maxHeightM);
    this.mesh.visible = fade > 0 && sources.surfaceAt(x, 0) !== 'water';
    if (!this.mesh.visible) return;
    const cast = shadowCast(sources.sunDirection(), height, this.cast);
    const [ox, oz] = cast.offset;
    const sunFlat = this.flatness(sources, x + ox, oz, ground);
    const belowFlat = this.flatness(sources, x, 0, ground);
    const gap = height - CG_ABOVE_WHEELS_M;
    const near = clamp(1 - gap / SHADOW.maxHeightM, 0, 1);
    const u = this.uniforms;
    u.uAircraft.value.set(x, 0);
    u.uOffset.value.set(ox, oz);
    u.uSoft.value = SOFT.base + SOFT.perMetre * Math.max(gap, 0);
    u.uSunOpacity.value = this.strength * cast.sun * sunFlat * fade * (0.55 + 0.45 * near);
    u.uAmbientOpacity.value = this.strength * belowFlat * fade * near * near;
    u.uAmbientScale.value = 1 + AMBIENT_GROWTH * Math.max(gap, 0);
    u.uContact.value = this.strength * belowFlat * (1 - smoothstep(gap, 0, SHADOW.contactGapM));
    this.placeParts(discs, spin);
    const ambientSize = AMBIENT_QUAD * u.uAmbientScale.value;
    const castSize = SHADOW.quadM + 2 * Math.hypot(ox, oz) + 4 * u.uSoft.value;
    const size = cast.sun > 0 ? Math.max(castSize, ambientSize) : ambientSize;
    this.mesh.position.set(x + ox / 2, ground + SHADOW.liftM, oz / 2);
    this.mesh.scale.set(size, 1, size);
  }

  private placeParts(discs: readonly DiscFrame[], spin: number): void {
    for (let index = 0; index < PODS && index < discs.length; index += 1) {
      const { centre, axis, rpm, stopped } = discs[index];
      const [cx, , cz] = centre;
      const [ax, ay, az] = axis;
      this.pods[index].set(
        cx + ax * TIP_POD.noseAhead,
        cz + az * TIP_POD.noseAhead,
        cx - ax * POD_TAIL_M,
        cz - az * POD_TAIL_M,
      );
      const blurred = smoothstep(stopped ? 0 : rpm, BLUR_RPM.from, BLUR_RPM.to);
      const shade = (DISC_SHADE.blades + (DISC_SHADE.blurred - DISC_SHADE.blades) * blurred) * spin;
      this.discs[index].set(cx, cz, Math.abs(ay) * PROPELLER_RADIUS_M, stopped ? 0 : shade);
    }
  }

  private flatness(sources: EffectSources, x: number, z: number, ground: number): number {
    let worst = 0;
    for (const [dx, dz] of CORNERS) {
      const height = sources.groundHeightAt(
        x + dx * SHADOW.sampleReachM,
        z + dz * SHADOW.sampleReachM,
      );
      worst = Math.max(worst, Math.abs(height - ground));
    }
    return 1 - smoothstep(worst, SHADOW.flatToleranceM * 0.5, SHADOW.flatToleranceM);
  }
}
