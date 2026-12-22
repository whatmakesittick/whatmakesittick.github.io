import {
  BackSide,
  CanvasTexture,
  Color,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PartContext } from '../context';
import { hash } from './geometry';

interface SkyLook {
  readonly zenith: string;
  readonly horizon: string;
  readonly haze: string;
  readonly glow: string;
  readonly cloud: string;
  readonly shade: string;
  readonly clouds: number;
}

const RADIUS = 1500;
const SEGMENTS = { around: 32, up: 16 } as const;
const CLOUD_PX = 256;
const CLOUD_PUFFS = 70;

export const SKY_LOOKS: Readonly<Record<Scheme, SkyLook>> = {
  dark: {
    zenith: '#2f4c78',
    horizon: '#e3a878',
    haze: '#b4b9c4',
    glow: '#ffc98e',
    cloud: '#f2c9a2',
    shade: '#5c5f78',
    clouds: 0.75,
  },
  light: {
    zenith: '#6f9fd3',
    horizon: '#d9e6ef',
    haze: '#eef2f4',
    glow: '#fff4dc',
    cloud: '#ffffff',
    shade: '#b7c3cf',
    clouds: 0.6,
  },
};

const VERTEX = `varying vec3 vDir;
void main(){
vDir=normalize(position);
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

const FRAGMENT = `uniform vec3 uZenith,uHorizon,uHaze,uGlow,uCloud,uShade,uSun;
uniform float uClouds;
uniform sampler2D uMap;
varying vec3 vDir;
void main(){
vec3 d=normalize(vDir);
float h=max(d.y,0.);
float s=max(dot(d,uSun),0.);
vec3 c=mix(uHorizon,uZenith,pow(smoothstep(0.,.75,h),.55));
c=mix(c,uHaze,(1.-smoothstep(0.,.12,h))*.5);
c+=uGlow*(.35*pow(s,6.)+.6*pow(s,60.));
vec2 p=d.xz/(h+.12)*.18;
vec4 m=texture2D(uMap,p+vec2(.13,.41));
float k=smoothstep(.35,.8,m.r*.7+texture2D(uMap,p*2.3).g*.45)*uClouds*smoothstep(.03,.25,h);
vec3 cc=mix(uShade,uCloud,smoothstep(.2,.9,m.b))+uGlow*.4*pow(s,4.);
gl_FragColor=vec4(mix(c,cc,k),1.);
#include <colorspace_fragment>
}`;

function puff(g: CanvasRenderingContext2D, i: number): void {
  const x = hash(i + 700) * CLOUD_PX;
  const y = hash(i + 710) * CLOUD_PX;
  const r = CLOUD_PX * (0.05 + 0.14 * hash(i + 720));
  const stretch = 1.6 + 1.8 * hash(i + 730);
  const tone = [90 + 120 * hash(i + 740), 60 + 140 * hash(i + 750), 80 + 175 * hash(i + 760)];
  const fill = `rgba(${tone.map(Math.round).join(',')},0.55)`;
  for (const dx of [-CLOUD_PX, 0, CLOUD_PX])
    for (const dy of [-CLOUD_PX, 0, CLOUD_PX]) {
      g.save();
      g.translate(x + dx, y + dy);
      g.scale(stretch, 1);
      const gradient = g.createRadialGradient(0, 0, 0, 0, 0, r);
      gradient.addColorStop(0, fill);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gradient;
      g.fillRect(-r, -r, 2 * r, 2 * r);
      g.restore();
    }
}

function paintClouds(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CLOUD_PX;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.fillStyle = '#000000';
  g.fillRect(0, 0, CLOUD_PX, CLOUD_PX);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < CLOUD_PUFFS; i++) puff(g, i);
  return canvas;
}

export interface SkyUnit {
  readonly mesh: Mesh;
  aim(sun: Vector3): void;
}

export function buildSky(context: PartContext): SkyUnit {
  const look = SKY_LOOKS[activeScheme()];
  const map = context.tracker.track(new CanvasTexture(paintClouds()));
  map.wrapS = map.wrapT = RepeatWrapping;
  const colour = (hex: string) => ({ value: new Color(hex) });
  const uniforms = {
    uZenith: colour(look.zenith),
    uHorizon: colour(look.horizon),
    uHaze: colour(look.haze),
    uGlow: colour(look.glow),
    uCloud: colour(look.cloud),
    uShade: colour(look.shade),
    uSun: { value: new Vector3(0, 1, 0) },
    uClouds: { value: look.clouds },
    uMap: { value: map },
  };
  const material = registered(
    context,
    UNDIMMED_GROUP,
    new ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: BackSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const geometry = context.tracker.track(new SphereGeometry(RADIUS, SEGMENTS.around, SEGMENTS.up));
  const mesh = new Mesh(geometry, material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    aim(sun) {
      uniforms.uSun.value.copy(sun).normalize();
    },
  };
}
