import { MeshStandardMaterial } from 'three';
import type { MeshStandardMaterialParameters } from 'three';
import type { BuildContext } from '../context';
import { OVERLAY_FINISH } from './constants';

const EMISSIVE_CHUNK = '#include <emissivemap_fragment>';
const TINTED_GLOW = `${EMISSIVE_CHUNK}
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
totalEmissiveRadiance *= vColor.rgb;
#endif`;
const CACHE_KEY = 'hoverboardOverlay';

export function overlayMaterial(
  context: BuildContext,
  group: string,
  finish: MeshStandardMaterialParameters,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    ...OVERLAY_FINISH,
    ...finish,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(EMISSIVE_CHUNK, TINTED_GLOW);
  };
  material.customProgramCacheKey = () => CACHE_KEY;
  context.materials.register(group, material);
  return context.tracker.track(material);
}
