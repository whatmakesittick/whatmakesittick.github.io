import { Vector4 } from 'three';
import type { Material, MeshStandardMaterial, Object3D } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { PORTAL, SHAFT, SHAFT_GROUND_Y } from '../../../model/layout';

const f = (value: number) => glslFloat(value, 3);
const EDGE_M = 0.05;
const OPENING = PORTAL.diameter / 2;
const SOFT = { base: 0.08, perMetre: 0.012 } as const;

export const PIT_SUN = { value: new Vector4(0, SHAFT.length, 0, 0) };

export const PIT_SUN_GLSL = `uniform vec4 uPitSun;
float pitSun(vec3 p,vec3 l){
if(uPitSun.z<.5||l.y<=0.)return 1.;
vec3 q=p-vec3(0.,0.,uPitSun.x);
if(abs(q.x)>${f(SHAFT.halfWidth + EDGE_M)}||q.z>uPitSun.y||q.y>${f(SHAFT_GROUND_Y)})return 1.;
float g=1.;
if(q.z< -${f(EDGE_M)}){
if(l.z<=0.)return 0.;
q+=l*(-q.z/l.z);
g=smoothstep(${f(SOFT.base)},-${f(SOFT.base)},length(q.xy)-${f(OPENING)});
}
float t=(${f(SHAFT_GROUND_Y)}-q.y)/l.y;
vec3 e=q+l*t;
float k=min(min(${f(SHAFT.halfWidth)}-abs(e.x),e.z),uPitSun.y-e.z);
float s=${f(SOFT.base)}+${f(SOFT.perMetre)}*t;
return g*smoothstep(-s,s,k);
}`;

const VERTEX_HEAD = 'varying vec3 vPitP;';
const VERTEX = `vec4 pitWorld=vec4(transformed,1.);
#ifdef USE_INSTANCING
pitWorld=instanceMatrix*pitWorld;
#endif
vPitP=(modelMatrix*pitWorld).xyz;`;

const FRAGMENT = `varying vec3 vPitP;
${PIT_SUN_GLSL}
#if NUM_DIR_LIGHTS > 0
void pitDirectional(const in DirectionalLight light,out IncidentLight incident){
getDirectionalLightInfo(light,incident);
incident.color*=pitSun(vPitP,normalize((vec4(incident.direction,0.)*viewMatrix).xyz));
}
#define getDirectionalLightInfo pitDirectional
#endif`;

function inject(source: string, anchor: string, addition: string): string {
  if (!source.includes(anchor)) throw new Error(`shader anchor missing: ${anchor}`);
  return source.replace(anchor, `${anchor}\n${addition}`);
}

function lit(material: Material): material is MeshStandardMaterial {
  return 'isMeshStandardMaterial' in material;
}

export function applyPitSun(root: Object3D): void {
  root.traverse((object) => {
    if (!('material' in object)) return;
    const materials = [object.material].flat() as Material[];
    materials.filter(lit).forEach((material) =>
      chainShaderPatch(material, 'pit-sun', (shader) => {
        shader.uniforms.uPitSun = PIT_SUN;
        const vertex = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
        shader.vertexShader = inject(vertex, '#include <project_vertex>', VERTEX);
        shader.fragmentShader = inject(
          shader.fragmentShader,
          '#include <lights_pars_begin>',
          FRAGMENT,
        );
      }),
    );
  });
}

export function setPitSun(portalZ: number, length: number, open: boolean): void {
  PIT_SUN.value.set(portalZ, length, open ? 1 : 0, 0);
}
