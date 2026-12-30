import { Vector2, Vector4 } from 'three';
import type { Shadow } from '../ids';

export const SUN_LEFT = `
float sunLeft(float ratio, float separation) {
  if (separation >= 1.0 + ratio) return 1.0;
  if (separation <= abs(1.0 - ratio)) {
    float shut = min(1.0, ratio * ratio);
    return (1.0 - shut) * (1.0 - 0.5 * pow(shut, 5.0));
  }
  float sunSide = (separation * separation + 1.0 - ratio * ratio) / (2.0 * separation);
  float moonSide = (separation * separation + ratio * ratio - 1.0) / (2.0 * separation * ratio);
  float kite = (1.0 + ratio - separation) * (separation + 1.0 - ratio)
    * (separation - 1.0 + ratio) * (separation + 1.0 + ratio);
  float lens = acos(clamp(sunSide, -1.0, 1.0))
    + ratio * ratio * acos(clamp(moonSide, -1.0, 1.0)) - 0.5 * sqrt(max(kite, 0.0));
  float covered = clamp(lens / 3.14159265, 0.0, 1.0);
  return (1.0 - covered) * (1.0 - 0.5 * pow(covered, 5.0));
}
`;

export const LEFT_AT = `
uniform vec4 uShadow;
uniform vec2 uCones;
${SUN_LEFT}
float leftAt(vec3 point) {
  float pale = uShadow.z - point.z * uCones.x;
  float dark = uShadow.w - point.z * uCones.y;
  float separation = 2.0 * length(uShadow.xy - point.xy) / (pale + dark);
  return sunLeft((pale - dark) / (pale + dark), separation);
}
`;

export interface ShadowUniforms {
  readonly uShadow: { value: Vector4 };
  readonly uCones: { value: Vector2 };
}

export function createShadowUniforms(): ShadowUniforms {
  return { uShadow: { value: new Vector4() }, uCones: { value: new Vector2() } };
}

export function setShadow({ uShadow, uCones }: ShadowUniforms, shadow: Shadow): void {
  uShadow.value.set(shadow.x, shadow.y, shadow.l1, shadow.l2);
  uCones.value.set(shadow.tanF1, shadow.tanF2);
}
