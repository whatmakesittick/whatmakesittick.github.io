import {
  CanvasTexture,
  Color,
  InstancedBufferAttribute,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import type { InstancedMesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../../ids';
import { GRAVITY } from '../../../model/constants';
import { PORTAL } from '../../../model/layout';
import { MOMENTS } from '../../../model/timeline';
import { THEME } from '../../../theme';
import { instancedOf, owned } from '../context';
import type { PartContext } from '../context';
import { CLOD_KIND, clodPose, heapScale } from './clods';
import type { Clod } from './clods';
import { wetColour } from './debris';
import { hash } from './geometry';
import type { Xyz } from './geometry';
import { FLOOR, HALF, LENGTH, OPENING, TOP } from './pieces';
import type { Cell } from './plug';

const ATLAS_PX = 256;
const BLOBS = 34;
const FACE_Z = -PORTAL.plugRecess + 0.05;
const TRICKLE_GRAINS = 56;
const CLEAR_S = [MOMENTS.groundGone + 2.5, MOMENTS.headThrough + 3.5];
const TRICKLE_END = MOMENTS.firstFall;
const TRICKLES = Array.from({ length: 10 }, (_, i) => {
  const x = (i / 9 - 0.5) * 10 + (hash(i + 10) - 0.5) * 0.8;
  return { x, y: Math.sqrt(OPENING ** 2 - x * x) - 0.15, start: 113 + 9 * hash(i + 30) ** 1.5 };
});

const VERTEX = `#include <common>
#include <clipping_planes_pars_vertex>
uniform float uPhase,uBeam;uniform vec2 uClear;uniform vec3 uWind,uCrumb,uDust,uCloud;uniform vec4 uBox;
attribute vec4 aA,aB,aC,aD;varying vec3 vCol;varying vec2 vUv,vC;varying float vA,vG;
void main(){
float t=uPhase-aA.w;if(aC.z>0.)t=t<0.||uPhase>aC.w?-1.:mod(t,aC.z);
float u=max(t,0.),g=step(aC.x,0.),d=max(aC.x,.001),e=exp(-d*u),s=mix(aD.x,aD.y,1.-exp(-3.*u/aB.w));
vec3 p=aA.xyz+aB.xyz*(1.-e)/d+(uWind*(1.-g)+vec3(0.,aC.y-4.905*g*u,0.))*u;
float lo=(g>0.&&p.z<.15?-sqrt(max(${(OPENING ** 2).toFixed(2)}-p.x*p.x,0.)):uBox.w)+.33*s;
float f=g>0.?(p.y>lo?min(1.5*u,2.4):0.):min(.35*max(0.,-aB.y*e),2.);
p.y=max(p.y,lo);
float c=smoothstep(uClear.x,uClear.y,uPhase)*(1.-g),h=smoothstep(uBox.w+2.,uBox.w+8.,p.y);
p.y-=c*h*2.5;p=clamp(p,vec3(-uBox.x,uBox.w,-.4)+.4*s,uBox.xyz-.4*s);
vA=step(0.,t)*step(t,aB.w)*aD.z*smoothstep(0.,(1.-g)*(.3+.04*aB.w)+.001,u)*(1.-smoothstep(mix(.3,.75,g)*aB.w,aB.w,u))*(1.-c*(.45+.55*h));
vG=g;vC=position.xy;
vec2 q=position.xy*s*step(.004,vA)*vec2(1.,1.+f);
vec3 w=p+vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*q.x+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*q.y;
float b=pow(.5+.5*sin((w.x+.35*w.z)*.55+1.7*sin((w.y*.62-w.z*.78)*.09+1.3)),4.)*(1.-.65*smoothstep(4.,12.,length(w.xy-vec2(0.,1.))));
float L=mix(mix(.58,.75,g),1.1,smoothstep(uBox.w,uBox.w+17.,p.y));
vCol=g>0.?mix(uCrumb,uDust,aD.w)*L:uCloud*(L+.55*uBeam*b);
vec2 k=vec2(mix(uv.x,1.-uv.x,step(4.,aD.w)),uv.y);float m=mod(aD.w,4.);
vUv=(k+vec2(mod(m,2.),floor(m/2.)))*.5;
vec4 mvPosition=modelViewMatrix*vec4(p,1.);mvPosition.xy+=q;gl_Position=projectionMatrix*mvPosition;
#include <clipping_planes_vertex>
}`;

const FRAGMENT = `#include <common>
#include <clipping_planes_pars_fragment>
uniform sampler2D uMap;varying vec3 vCol;varying vec2 vUv,vC;varying float vA,vG;
void main(){
#include <clipping_planes_fragment>
float d=length(vC)*2.,m=texture2D(uMap,vUv).r,n=texture2D(uMap,vUv+vec2(0.,.05)).r*(1.-vG);
float a=vA*mix(1.6*m*(1.-smoothstep(.5,1.,d)),1.-smoothstep(.7,1.,d),vG);
if(a<.003)discard;
gl_FragColor=vec4(vCol*(1.-.35*vG*smoothstep(-.4,.5,-vC.y)-.45*n),min(a,.85+.15*vG));
#include <colorspace_fragment>
}`;

type List = number[];
type Rand = (n: number) => number;

function grain(
  list: List,
  o: Xyz,
  v: Xyz,
  start: number,
  life: number,
  size: number,
  mix: number,
  end = 0,
) {
  list.push(...o, start, ...v, life, 0, 0, end ? life : 0, end, size, size, 1, mix);
}

function puff(
  list: List,
  o: Xyz,
  v: Xyz,
  [start, life, drag, rise]: Xyz | number[],
  size: Xyz | number[],
  opacity: number,
) {
  list.push(
    ...o,
    start,
    ...v,
    life,
    drag,
    rise,
    0,
    0,
    size[0],
    size[1],
    opacity,
    Math.floor(hash(list.length) * 8),
  );
}

function spread(count: number, seed: number, make: (k: number, h: Rand) => void): void {
  for (let k = 0; k < count; k++) make(k, (n) => hash(seed + k * 13 + n));
}

function fallS(y: number): number {
  return Math.sqrt((2 * Math.max(0.2, y - FLOOR)) / GRAVITY);
}

function grains(list: List, cells: readonly Cell[], clods: readonly Clod[]): void {
  TRICKLES.forEach(({ x, y, start }, i) => {
    const period = Math.sqrt((2 * (y + OPENING)) / GRAVITY) + 0.25;
    spread(TRICKLE_GRAINS, i * 40, (k, h) => {
      const jitter = (h(0) - 0.5) * 0.14;
      const at = start + (k / TRICKLE_GRAINS) * period;
      grain(
        list,
        [x + jitter, y, -0.06],
        [jitter * 0.3, 0, 0.03 + 0.04 * h(1)],
        at,
        period,
        0.08 + 0.07 * h(2),
        k % 3 ? 1 : 0,
        TRICKLE_END,
      );
    });
  });
  spread(16, 400, (stream, s) => {
    const angle = Math.PI * (0.18 + (0.64 * (stream + s(0))) / 16);
    const [x, y] = [OPENING * Math.cos(angle), OPENING * Math.sin(angle) - 0.25];
    const [start, end] = [MOMENTS.firstFall + 0.3 + 4 * s(1), MOMENTS.headThrough + 1.5 + 3 * s(2)];
    const period = Math.sqrt((2 * (y - FLOOR)) / GRAVITY);
    spread(34, stream * 60, (k, h) => {
      const jitter = (h(0) - 0.5) * 0.9;
      const o: Xyz = [x + jitter, y, FACE_Z + 0.2 * h(1)];
      grain(
        list,
        o,
        [jitter * 0.3, -0.5 * h(2), 0.3 + 0.5 * h(3)],
        start + (k / 34) * period,
        period,
        0.06 + 0.12 * h(4) ** 2,
        0.1,
        end,
      );
    });
  });
  cells.forEach((cell) =>
    spread(20, cell.index * 50, (_k, h) => {
      const corner = cell.points[Math.floor(h(0) * cell.points.length)];
      const t = h(1);
      const y = cell.centre[1] + (corner[1] - cell.centre[1]) * t;
      const o: Xyz = [cell.centre[0] + (corner[0] - cell.centre[0]) * t, y, FACE_Z];
      grain(
        list,
        o,
        [(h(2) - 0.5) * 0.8, 0.3 * (h(3) - 0.5), 0.5 + 1.1 * h(4)],
        cell.release + 0.3 * h(5),
        fallS(y) + 1.5,
        0.05 + 0.1 * h(6),
        0,
      );
    }),
  );
  clods.forEach((clod) => {
    if (clod.kind !== CLOD_KIND.slab) return;
    spread(12, clod.seed * 7, (k, h) => {
      const since = clod.tipS + (k / 12) * clod.landS * 0.8;
      const a = clodPose(clod, since, heapScale(0));
      const b = clodPose(clod, since + 0.05, heapScale(0));
      const v: Xyz = [(b.x - a.x) * 20 + h(0) - 0.5, (b.y - a.y) * 20 + 2, (b.z - a.z) * 20];
      grain(
        list,
        [a.x + (h(1) - 0.5) * clod.size[0] * 0.6, a.y, a.z],
        v,
        clod.release + since,
        fallS(a.y) + 1,
        0.06 + 0.12 * h(2),
        0.15,
      );
    });
  });
}

function fields(list: List): void {
  spread(84, 9000, (k, h) => {
    const angle = Math.PI * (0.15 + 0.7 * h(1));
    const rim = k % 3 !== 0;
    const r = OPENING * (rim ? 0.97 : 0.45 + 0.5 * h(2));
    const v: Xyz = rim ? [0, -3.2, 0.5] : [(h(3) - 0.5) * 0.6, -0.4, 0.6 + 0.6 * h(4)];
    const time = [MOMENTS.firstDust + 0.2 + 13.8 * h(5) ** 0.8, 4 + 2 * h(6), rim ? 0.6 : 1, 0.02];
    puff(
      list,
      [r * Math.cos(angle), r * Math.sin(angle) - (rim ? 0.3 : 0), -0.2],
      v,
      time,
      [0.4, (rim ? 2.2 : 1.8) + 1.2 * h(7)],
      (rim ? 0.33 : 0.15) + 0.12 * (k / 84),
    );
  });
  TRICKLES.forEach(({ x, start }, i) =>
    spread(5, 9100 + i * 31, (k, h) => {
      const time = [start + 1.8 + ((TRICKLE_END - start - 3) * (k + h(2))) / 5, 3 + h(3), 1, 0.12];
      puff(
        list,
        [x, 0.2 - Math.sqrt(OPENING ** 2 - x * x), -0.25],
        [(h(1) - 0.5) * 0.8, 0.25, 0.45],
        time,
        [0.3, 1.3 + 0.5 * h(4)],
        0.32,
      );
    }),
  );
  spread(68, 9500, (_k, h) => {
    const time = [MOMENTS.firstFall + 1.6 + 10 * h(5), 10 + 4 * h(6), 0.3 + 0.2 * h(7), 0.04];
    puff(
      list,
      [(h(1) - 0.5) * 9, FLOOR + 0.8, 1.5 + 2.5 * h(2)],
      [(h(3) - 0.5) * 5, 0, 2.5 + 4 * h(4)],
      time,
      [2, 4.5 + 3 * h(8)],
      0.43,
    );
  });
  spread(46, 9900, (_k, h) => {
    const time = [MOMENTS.groundGone + 1 + 2.5 * h(5), 12 + 4 * h(6), 1, 0];
    puff(
      list,
      [(h(1) - 0.5) * 17, FLOOR + 0.8 + 2 * h(2) ** 2, 0.6 + 6 * h(3)],
      [(h(4) - 0.5) * 0.6, 0, 0.4],
      time,
      [3, 5 + 2 * h(7)],
      0.3,
    );
  });
  spread(32, 9300, (_k, h) => {
    const time = [MOMENTS.groundGone + 6 * h(4), 22 + 8 * h(5), 1, 0.05];
    puff(
      list,
      [(h(1) - 0.5) * 20, FLOOR + 2 + 15 * h(2), 1 + 15 * h(3)],
      [0, 0.1, 0.2],
      time,
      [8, 12 + 4 * h(6)],
      0.14,
    );
  });
  spread(60, 9700, (_k, h) => {
    const angle = Math.PI * (0.2 + 0.6 * h(1));
    const time = [MOMENTS.firstFall + 0.5 + 12 * h(3), 4 + 2 * h(4), 0.55, 0];
    puff(
      list,
      [OPENING * Math.cos(angle), OPENING * Math.sin(angle) - 0.4, 0.2],
      [0, -5 - 3 * h(2), 0.6],
      time,
      [0.6, 2.6 + 1.5 * h(5)],
      0.3,
    );
  });
}

function clodPuffs(list: List, clod: Clod): void {
  const slab = clod.kind === CLOD_KIND.slab;
  const heavy = slab ? Math.min(1.2, clod.size[0] / 2) : 0.15;
  const pose = clodPose(clod, clod.tipS + clod.landS, heapScale(0));
  const land = clod.release + clod.tipS + clod.landS;
  spread(Math.round(2 + 7 * heavy), clod.seed * 53, (k, h) => {
    const wall = k % 4 === 0;
    const angle = Math.PI * (0.05 + 0.9 * h(1));
    const speed = (1.5 + 4 * h(2)) * (0.5 + heavy);
    const v: Xyz = wall
      ? [Math.cos(angle) * 1.5, 2.5 + 2 * h(3), -1]
      : [Math.cos(angle) * speed, 0.6 * h(3), Math.sin(angle) * speed];
    const time = [
      land + 0.03 * k,
      6 + 4 * h(4),
      0.7 + 0.6 * h(5),
      (wall ? 0.35 : 0.06) + 0.2 * h(6),
    ];
    puff(
      list,
      [pose.x, clod.landY + 0.2, pose.z],
      v,
      time,
      [1.2 + heavy, 3.5 + 4 * h(7) * (0.5 + heavy)],
      0.4 + 0.25 * heavy,
    );
  });
  if (!slab) return;
  spread(3, clod.seed * 3, (k, h) => {
    const since = clod.tipS * 0.6 + k * 0.5;
    if (since > clod.tipS + clod.landS) return;
    const at = clodPose(clod, since, heapScale(0));
    puff(
      list,
      [at.x, at.y, at.z],
      [0.3 * (h(0) - 0.5), 0.6, 0.4],
      [clod.release + since, 5 + 2 * h(1), 1, 0.1],
      [0.8, 2.6 + clod.size[0] * 0.5],
      0.38,
    );
  });
}

function paintAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS_PX;
  const g = canvas.getContext('2d');
  const cell = ATLAS_PX / 2;
  if (g) g.fillRect(0, 0, ATLAS_PX, ATLAS_PX);
  for (let i = 0; g && i < 4 * BLOBS; i++) {
    const c = Math.floor(i / BLOBS);
    const k = c * 100 + (i % BLOBS);
    const angle = hash(k + 1) * Math.PI * 2;
    const reach = cell * 0.26 * Math.sqrt(hash(k + 2));
    const x = ((c % 2) + 0.5) * cell + Math.cos(angle) * reach;
    const y = (Math.floor(c / 2) + 0.5) * cell + Math.sin(angle) * reach * 0.8;
    const r = cell * (0.09 + 0.15 * hash(k + 3));
    const gradient = g.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, `rgba(255,255,255,${0.16 + 0.16 * hash(k + 4)})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return canvas;
}

export interface ParticlesUnit {
  mesh: InstancedMesh;
  update(state: AssemblyState): void;
}

export function buildParticles(
  context: PartContext,
  cells: readonly Cell[],
  clods: readonly Clod[],
): ParticlesUnit {
  const list: List = [];
  grains(list, cells, clods);
  fields(list);
  clods.forEach((clod) => clod.kind !== CLOD_KIND.crumb && clodPuffs(list, clod));
  const count = list.length / 16;
  const geometry = new PlaneGeometry(1, 1);
  ['aA', 'aB', 'aC', 'aD'].forEach((name, j) => {
    const values = Float32Array.from(
      { length: count * 4 },
      (_, i) => list[(i >> 2) * 16 + j * 4 + (i & 3)],
    );
    geometry.setAttribute(name, new InstancedBufferAttribute(values, 4));
  });
  const uniforms = {
    uPhase: { value: 0 },
    uBeam: { value: 0 },
    uMap: { value: context.tracker.track(new CanvasTexture(paintAtlas())) },
    uWind: { value: [0.38, 0.02, 0.1] },
    uBox: { value: [HALF - 0.5, TOP, LENGTH, FLOOR] },
    uClear: { value: CLEAR_S },
    uCrumb: { value: new Color(...wetColour(1.05)) },
    uDust: { value: new Color('#e2d5bb') },
    uCloud: {
      value: new Color('#a39580')
        .lerp(new Color(THEME.strengthened), 0.35)
        .multiply(new Color(1, 1, 1).lerp(new Color(THEME.daylight), 0.4)),
    },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    clipping: true,
  });
  const mesh = instancedOf(context, geometry, owned(context, UNDIMMED_GROUP, material), count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    update(state) {
      uniforms.uPhase.value = state.phase;
      uniforms.uBeam.value = state.run.daylight * (0.3 + 0.7 * state.run.plug.fallen);
    },
  };
}
