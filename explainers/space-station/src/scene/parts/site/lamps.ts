import { Vector4 } from 'three';
import type { IUniform, Material, Matrix4, Vector3 } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { insertAfter } from '../shaderInserts';

const LAMP_COUNT = 4;

export interface LampUniforms {
  readonly uLampPlaceAndPower: IUniform<Vector4[]>;
  readonly uLampWayAndEdge: IUniform<Vector4[]>;
}

const fresh = (): Vector4[] => Array.from({ length: LAMP_COUNT }, () => new Vector4());
const known = new WeakMap<object, LampUniforms>();

export function lampsOf(scene: object): LampUniforms {
  const lamps = known.get(scene) ?? {
    uLampPlaceAndPower: { value: fresh() },
    uLampWayAndEdge: { value: fresh() },
  };
  known.set(scene, lamps);
  return lamps;
}

const HEAD = /* glsl */ `
uniform vec4 uLampPlaceAndPower[${LAMP_COUNT}];
uniform vec4 uLampWayAndEdge[${LAMP_COUNT}];
`;

const BODY = /* glsl */ `
for (int i = 0; i < ${LAMP_COUNT}; i++) {
if (uLampPlaceAndPower[i].w <= 0.0) continue;
vec3 toLamp = uLampPlaceAndPower[i].xyz - vSpace;
float far2 = dot(toLamp, toLamp);
toLamp *= inversesqrt(far2);
float edge = uLampWayAndEdge[i].w;
float beam = smoothstep(edge, mix(edge, 1.0, 0.6), -dot(toLamp, uLampWayAndEdge[i].xyz));
if (beam <= 0.0) continue;
IncidentLight lamp;
lamp.direction = normalize((viewMatrix * vec4(toLamp, 0.0)).xyz);
lamp.color = vec3(1.0, 0.95, 0.87) * uLampPlaceAndPower[i].w * beam / (0.5 + far2);
lamp.visible = true;
RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
`;

export function lampLit<M extends Material>(material: M, scene: object): M {
  return chainShaderPatch(material, `lamps-${LAMP_COUNT}`, (shader) => {
    Object.assign(shader.uniforms, lampsOf(scene));
    shader.fragmentShader = insertAfter(
      shader.fragmentShader,
      ['#include <common>', HEAD],
      ['#include <lights_fragment_maps>', BODY],
    );
  });
}

export interface Lamp {
  readonly at: Vector3;
  readonly aim: Vector3;
  readonly power: number;
  readonly halfAngle: number;
}

export function setLamp(lamps: LampUniforms, index: number, lamp: Lamp, frame: Matrix4): void {
  const { x, y, z } = lamp.at.clone().applyMatrix4(frame);
  const way = lamp.aim.clone().sub(lamp.at).transformDirection(frame);
  lamps.uLampPlaceAndPower.value[index].set(x, y, z, lamp.power);
  lamps.uLampWayAndEdge.value[index].set(way.x, way.y, way.z, Math.cos(lamp.halfAngle));
}
