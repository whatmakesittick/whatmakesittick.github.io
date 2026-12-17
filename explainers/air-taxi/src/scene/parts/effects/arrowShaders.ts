const BILLBOARD = /* glsl */ `
uniform vec2 uViewport;
float metresPerPixel(vec3 viewPoint) {
  return 2.0 * max(-viewPoint.z, 0.01) / (projectionMatrix[1][1] * max(uViewport.y, 1.0));
}
vec3 sideOf(vec3 direction, vec3 viewPoint) {
  vec3 side = cross(direction, normalize(-viewPoint));
  float size = length(side);
  return size > 1e-4 ? side / size : vec3(1.0, 0.0, 0.0);
}
`;

export const ARROW_VERTEX = /* glsl */ `
uniform vec3 uOrigin;
uniform vec3 uDir;
uniform float uLength;
uniform vec4 uShape;
uniform float uMinPx;
uniform float uPadPx;
varying vec2 vLocal;
varying float vMpp;
varying vec4 vShape;
varying float vLength;
${BILLBOARD}
void main() {
  vec3 origin = (modelViewMatrix * vec4(uOrigin, 1.0)).xyz;
  vec3 direction = normalize((modelViewMatrix * vec4(uDir, 0.0)).xyz);
  vec3 middle = origin + direction * (0.5 * uLength);
  vec3 side = sideOf(direction, middle);
  float mpp = metresPerPixel(middle);
  float grow = max(1.0, uMinPx * mpp / uShape.x);
  vec4 shape = vec4(uShape.xyz * grow, uShape.w);
  shape.z = min(shape.z, uLength * 0.55);
  float pad = uPadPx * mpp;
  float halfWidth = max(shape.x, shape.y * shape.w) + pad;
  float along = mix(-pad, uLength + pad, position.y + 0.5);
  float across = position.x * 2.0 * halfWidth;
  vLocal = vec2(across, along);
  vMpp = mpp;
  vShape = shape;
  vLength = uLength;
  gl_Position = projectionMatrix * vec4(origin + direction * along + side * across, 1.0);
}
`;

export const ARROW_FRAGMENT = /* glsl */ `
uniform vec3 uColorLow;
uniform vec3 uColorHigh;
uniform float uSplit;
uniform vec4 uOutline;
uniform float uOutlinePx;
uniform float uGlow;
uniform float uGlowPx;
uniform float uDash;
uniform float uHatch;
uniform float uOpacity;
varying vec2 vLocal;
varying float vMpp;
varying vec4 vShape;
varying float vLength;

float arrowField(vec2 p, out float halfAt) {
  float neck = vLength - vShape.z * vShape.w;
  float shaft = max(abs(p.x) - vShape.x, max(-p.y, p.y - neck));
  halfAt = vShape.x;
  if (vShape.w < 0.5) return shaft;
  float slope = vShape.z / sqrt(vShape.z * vShape.z + vShape.y * vShape.y);
  float widthAt = vShape.y * (vLength - p.y) / max(vShape.z, 1e-4);
  float head = max((abs(p.x) - widthAt) * slope, neck - p.y);
  if (p.y > neck) halfAt = max(widthAt, vShape.x * 0.25);
  return min(shaft, head);
}

void main() {
  float halfAt;
  float field = arrowField(vLocal, halfAt);
  float px = field / vMpp;
  float u = clamp(vLocal.x / halfAt, -1.0, 1.0);
  float round = sqrt(1.0 - u * u);
  vec3 base = vLocal.y < uSplit ? uColorLow : uColorHigh;
  vec3 fill = base * (0.74 + 0.36 * round);
  fill += vec3(0.2) * exp(-pow((u + 0.4) / 0.24, 2.0));
  float seam = step(0.0, uSplit) * step(uSplit, vLength - 0.01);
  seam *= smoothstep(1.6, 0.6, abs(vLocal.y - uSplit) / vMpp);
  fill = mix(fill, uOutline.rgb, seam);
  float body = smoothstep(0.6, -0.6, px);
  float inner = smoothstep(-uOutlinePx + 0.6, -uOutlinePx - 0.6, px);
  vec3 color = mix(uOutline.rgb, fill, inner);
  float alpha = body * mix(uOutline.a, 1.0, inner);
  float glow = uGlow * exp(-max(px, 0.0) / uGlowPx) * (1.0 - body);
  if (uHatch > 0.0) {
    float stripe = fract((vLocal.y + vLocal.x) / uHatch);
    float band = smoothstep(0.0, 0.08, stripe) * smoothstep(0.58, 0.5, stripe);
    alpha = body * mix(uOutline.a, mix(0.38, 1.0, band), inner);
  } else if (uDash > 0.0) {
    float neck = vLength - vShape.z * vShape.w;
    float phase = fract(vLocal.y / uDash);
    float edge = 0.6 * vMpp / uDash;
    float dash = smoothstep(0.0, edge, phase) * smoothstep(0.6 + edge, 0.6, phase);
    dash = max(dash, step(neck, vLocal.y) * vShape.w);
    alpha *= dash;
    glow *= dash;
  }
  float total = alpha + glow * (1.0 - alpha);
  if (total < 0.003) discard;
  vec3 mixed = (color * alpha + base * glow * (1.0 - alpha)) / total;
  gl_FragColor = vec4(mixed, total * uOpacity);
  #include <colorspace_fragment>
}
`;

export const RING_VERTEX = /* glsl */ `
uniform vec3 uOrigin;
uniform vec3 uDir;
uniform vec2 uRadius;
uniform float uMinPx;
uniform float uPadPx;
varying vec2 vLocal;
varying float vMpp;
varying vec2 vRadius;
${BILLBOARD}
void main() {
  vec3 centre = (modelViewMatrix * vec4(uOrigin, 1.0)).xyz;
  vec3 up = normalize((modelViewMatrix * vec4(uDir, 0.0)).xyz);
  vec3 side = sideOf(up, centre);
  vec3 lift = normalize(cross(normalize(-centre), side));
  float mpp = metresPerPixel(centre);
  float grow = max(1.0, uMinPx * mpp / uRadius.x);
  vec2 radius = uRadius * grow;
  vec2 extent = radius + vec2(uPadPx * mpp);
  vLocal = position.xy * 2.0 * extent;
  vMpp = mpp;
  vRadius = radius;
  gl_Position = projectionMatrix * vec4(centre + side * vLocal.x + lift * vLocal.y, 1.0);
}
`;

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec4 uOutline;
uniform float uThicknessPx;
uniform float uOutlinePx;
uniform float uGlow;
uniform float uGlowPx;
uniform float uFront;
uniform float uOpacity;
varying vec2 vLocal;
varying float vMpp;
varying vec2 vRadius;
void main() {
  if ((vLocal.y < 0.0 ? 1.0 : 0.0) != uFront) discard;
  vec2 q = vLocal / vRadius;
  float size = max(length(q), 1e-4);
  float gradient = max(length(q / vRadius) / size, 1e-4);
  float distancePx = abs((size - 1.0) / gradient) / vMpp - 0.5 * uThicknessPx;
  float body = smoothstep(0.6, -0.6, distancePx);
  float inner = smoothstep(-uOutlinePx + 0.6, -uOutlinePx - 0.6, distancePx);
  vec3 color = mix(uOutline.rgb, uColor, inner);
  float alpha = body * mix(uOutline.a, 1.0, inner);
  float glow = uGlow * exp(-max(distancePx, 0.0) / uGlowPx) * (1.0 - body);
  float total = alpha + glow * (1.0 - alpha);
  if (total < 0.003) discard;
  vec3 mixed = (color * alpha + uColor * glow * (1.0 - alpha)) / total;
  gl_FragColor = vec4(mixed, total * uOpacity);
  #include <colorspace_fragment>
}
`;

export const CENTRE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec4 uOutline;
uniform float uOutlinePx;
uniform float uGlow;
uniform float uGlowPx;
uniform float uOpacity;
varying vec2 vLocal;
varying float vMpp;
varying vec2 vRadius;
void main() {
  float distancePx = (length(vLocal) - vRadius.x) / vMpp;
  float body = smoothstep(0.6, -0.6, distancePx);
  float inner = smoothstep(-uOutlinePx + 0.6, -uOutlinePx - 0.6, distancePx);
  float quarter = step(0.0, vLocal.x * vLocal.y);
  vec3 fill = mix(uColor, uOutline.rgb, quarter);
  vec3 color = mix(uOutline.rgb, fill, inner);
  float alpha = body * mix(uOutline.a, 1.0, inner);
  float glow = uGlow * exp(-max(distancePx, 0.0) / uGlowPx) * (1.0 - body);
  float total = alpha + glow * (1.0 - alpha);
  if (total < 0.003) discard;
  gl_FragColor = vec4((color * alpha + uColor * glow * (1.0 - alpha)) / total, total * uOpacity);
  #include <colorspace_fragment>
}
`;
