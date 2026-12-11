import type { Material } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { activeScheme } from '@core/theme';
import { THEME } from '../../../theme';
import { FINISHES } from '../../finishes';
import { inject } from '../shaderChunks';
import { withSurface } from '../surfaces';

const LIGHT = activeScheme() === 'light';
const BODY_REFLECTION = LIGHT ? 2.6 : 1.8;
const RIM = { innerPx: 1.2, outerPx: 3.2, light: 0.85, opacity: 0.9 } as const;
const EDGE = { shade: LIGHT ? 0.85 : 0, tone: '0.32, 0.37, 0.4' } as const;
const STREAK = { from: 0.5, peak: 0.62, to: 0.78, floor: 0.4, light: 0.4, opacity: 0.35 } as const;

function glsl(value: number): string {
  return value.toFixed(2);
}

function gloss(color: string, roughness: number): MaterialFinish {
  return { color, roughness, metalness: 0, envMapIntensity: BODY_REFLECTION };
}

export const BODY = gloss(LIGHT ? '#25282d' : '#1d1f23', 0.14);
export const LID = gloss(LIGHT ? '#33363c' : '#2b2e33', 0.18);
export const CARAFE_GLASS_FINISH = withSurface(
  { ...FINISHES.glass, roughness: 0.02, envMapIntensity: 3.2 },
  'glass',
);
export const TANK_FINISH: MaterialFinish = { ...FINISHES.tank, opacity: 0.12, roughness: 0.08 };
export const PAPER_FINISH: MaterialFinish = { ...FINISHES.paper, flatShading: true };
export const PLATE_FINISH: MaterialFinish = {
  ...FINISHES.hotPlate,
  roughness: 0.5,
  metalness: 0.4,
};
export const FOAM_FINISH: MaterialFinish = { color: THEME.crema, roughness: 0.45, metalness: 0 };

const RIM_FRAGMENT = /* glsl */ `
float rimPx = (uCutZ - vCutZ) / max(fwidth(vCutZ), 1e-6);
float rimLine = 1.0 - smoothstep(${glsl(RIM.innerPx)}, ${glsl(RIM.outerPx)}, rimPx);
outgoingLight = mix(outgoingLight, vec3(1.0), ${glsl(RIM.light)} * rimLine);
diffuseColor.a = mix(diffuseColor.a, ${glsl(RIM.opacity)}, rimLine);
float streakSide = abs(normal.x);
float streak = smoothstep(${glsl(STREAK.from)}, ${glsl(STREAK.peak)}, streakSide) * (1.0 - smoothstep(${glsl(STREAK.peak)}, ${glsl(STREAK.to)}, streakSide)) * step(0.0, normal.y + ${glsl(STREAK.floor)});
outgoingLight = mix(outgoingLight, vec3(${EDGE.tone}), ${glsl(EDGE.shade)} * glassEdge);
outgoingLight += ${glsl(STREAK.light)} * streak;
diffuseColor.a = mix(diffuseColor.a, ${glsl(STREAK.opacity)}, streak);
`;

export function glassRim<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'drip-glass-rim', (shader) => {
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      RIM_FRAGMENT,
      true,
    );
  });
}
