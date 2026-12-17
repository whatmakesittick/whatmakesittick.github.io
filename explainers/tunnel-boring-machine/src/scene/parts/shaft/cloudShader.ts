export const CLOUD_VERTEX = `
#include <common>
#include <clipping_planes_pars_vertex>
uniform float uPhase; uniform vec3 uWind; uniform float uFloor; uniform vec3 uBox; uniform vec2 uClear;
attribute vec3 aOrigin; attribute vec3 aVelocity; attribute vec4 aTime; attribute vec4 aLook;
varying vec2 vUv; varying vec2 vCorner; varying float vAlpha; varying float vLight; varying vec3 vLocal;
void main() {
  float t = uPhase - aTime.x;
  float alive = step(0.0, t) * step(t, aTime.y);
  float tt = max(t, 0.0);
  float size = mix(aLook.x, aLook.y, 1.0 - exp(-3.0 * tt / aTime.y));
  vec3 p = aOrigin + aVelocity * (1.0 - exp(-aTime.z * tt)) / aTime.z;
  p += (uWind + vec3(0.0, aTime.w, 0.0)) * tt;
  p.y = max(p.y, uFloor + 0.32 * size);
  float clearing = smoothstep(uClear.x, uClear.y, uPhase);
  float high = smoothstep(uFloor + 2.0, uFloor + 8.0, p.y);
  p.y -= clearing * high * 2.5;
  vec3 inset = vec3(0.4 * size);
  p = clamp(p, vec3(-uBox.x, uFloor, -0.4) + inset, uBox - inset);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  float fall = max(0.0, -aVelocity.y * exp(-aTime.z * tt));
  mvPosition.xy += position.xy * size * alive * vec2(1.0, 1.0 + min(fall * 0.35, 2.0));
  gl_Position = projectionMatrix * mvPosition;
  float cell = mod(aLook.w, 4.0);
  float flip = step(4.0, aLook.w);
  vec2 corner = vec2(mix(uv.x, 1.0 - uv.x, flip), uv.y);
  vUv = (corner + vec2(mod(cell, 2.0), floor(cell / 2.0))) * 0.5;
  vCorner = position.xy;
  vLocal = p + (right * position.x + up * position.y) * size;
  float fade = smoothstep(0.0, 0.3 + 0.04 * aTime.y, tt) * (1.0 - smoothstep(0.3 * aTime.y, aTime.y, tt));
  vAlpha = alive * aLook.z * fade * (1.0 - clearing * (0.45 + 0.55 * high));
  vLight = mix(0.58, 1.1, smoothstep(uFloor, uFloor + 18.0, p.y));
  #include <clipping_planes_vertex>
}`;

export const CLOUD_FRAGMENT = `
#include <common>
#include <clipping_planes_pars_fragment>
uniform sampler2D uMap; uniform vec3 uColor; uniform vec3 uSky; uniform float uBeam;
varying vec2 vUv; varying vec2 vCorner; varying float vAlpha; varying float vLight; varying vec3 vLocal;
float beams(vec3 p) {
  float across = p.x + 0.35 * p.z;
  float along = p.y * 0.62 - p.z * 0.78;
  float stripes = pow(0.5 + 0.5 * sin(across * 0.55 + 1.7 * sin(along * 0.09 + 1.3)), 4.0);
  float near = 1.0 - smoothstep(4.0, 12.0, length(p.xy - vec2(0.0, 1.0)));
  return stripes * (0.35 + 0.65 * near);
}
void main() {
  #include <clipping_planes_fragment>
  float envelope = 1.0 - smoothstep(0.25, 0.5, length(vCorner));
  float density = texture2D(uMap, vUv).r;
  float above = texture2D(uMap, vUv + vec2(0.0, 0.05)).r;
  float alpha = vAlpha * density * envelope * 1.6;
  if (alpha < 0.003) discard;
  float lit = vLight * (1.0 - 0.45 * above) + 0.55 * uBeam * beams(vLocal);
  gl_FragColor = vec4(uColor * mix(vec3(1.0), uSky, 0.4) * lit, min(alpha, 0.85));
  #include <colorspace_fragment>
}`;
