const BILLBOARD = /* glsl */ `
uniform vec2 uViewport;
uniform float uNear;
vec3 nearSide(vec3 local){
vec3 world=(modelMatrix*vec4(local,1.)).xyz;
return local+vec3(.0,.0,uNear*clamp((cameraPosition.z-world.z)*.5,-1.,1.));
}
float metresPerPixel(vec3 viewPoint){
return 2.*max(-viewPoint.z,.01)/(projectionMatrix[1][1]*max(uViewport.y,1.));
}
vec3 sideOf(vec3 direction,vec3 viewPoint){
vec3 side=cross(direction,normalize(-viewPoint));
float size=length(side);
return size>1e-4?side/size:vec3(1.,.0,.0);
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
void main(){
vec3 origin=(modelViewMatrix*vec4(nearSide(uOrigin),1.)).xyz;
vec3 direction=normalize((modelViewMatrix*vec4(uDir,.0)).xyz);
vec3 middle=origin+direction*(.5*uLength);
vec3 side=sideOf(direction,middle);
float mpp=metresPerPixel(middle);
float grow=max(1.,uMinPx*mpp/uShape.x);
vec4 shape=vec4(uShape.xyz*grow,uShape.w);
shape.yz*=min(1.,uLength*.55/max(shape.z,1e-4));
float pad=uPadPx*mpp;
float halfWidth=max(shape.x,shape.y*shape.w)+pad;
float along=mix(-pad,uLength+pad,position.y+.5);
float across=position.x*2.*halfWidth;
vLocal=vec2(across,along);
vMpp=mpp;
vShape=shape;
vLength=uLength;
gl_Position=projectionMatrix*vec4(origin+direction*along+side*across,1.);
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
uniform float uPadPx;
uniform float uXray;
uniform float uDash;
uniform float uHatch;
uniform float uOpacity;
varying vec2 vLocal;
varying float vMpp;
varying vec4 vShape;
varying float vLength;

float arrowField(vec2 p,out float halfAt){
float neck=vLength-vShape.z*vShape.w;
float shaft=max(abs(p.x)-vShape.x,max(-p.y,p.y-neck));
halfAt=vShape.x;
if(vShape.w<.5)return shaft;
float slope=vShape.z/sqrt(vShape.z*vShape.z+vShape.y*vShape.y);
float widthAt=vShape.y*(vLength-p.y)/max(vShape.z,1e-4);
float head=max((abs(p.x)-widthAt)*slope,neck-p.y);
if(p.y>neck)halfAt=max(widthAt,vShape.x*.25);
return min(shaft,head);
}

void main(){
float halfAt;
float field=arrowField(vLocal,halfAt);
float px=field/vMpp;
float u=clamp(vLocal.x/halfAt,-1.,1.);
float round=sqrt(1.-u*u);
vec3 base=vLocal.y<uSplit?uColorLow:uColorHigh;
vec3 fill=base*(.74+.36*round);
fill+=vec3(.2)*exp(-pow((u+.4)/.24,2.));
float seam=step(.0,uSplit)*step(uSplit,vLength-.01);
seam*=smoothstep(1.6,.6,abs(vLocal.y-uSplit)/vMpp);
fill=mix(fill,uOutline.rgb,seam);
float body=smoothstep(.6,-.6,px);
float inner=smoothstep(-uOutlinePx+.6,-uOutlinePx-.6,px);
vec3 color=mix(uOutline.rgb,fill,inner);
float alpha=body*mix(uOutline.a,1.,inner);
float glow=uGlow*exp(-max(px,.0)/uGlowPx)*(1.-body)*smoothstep(uPadPx,.45*uPadPx,px);
if(uHatch>.0){
float stripe=fract((vLocal.y+vLocal.x)/uHatch);
float band=smoothstep(.0,.08,stripe)*smoothstep(.58,.5,stripe);
alpha=body*mix(uOutline.a,mix(.38,1.,band),inner);
}else if(uDash>.0){
float neck=vLength-vShape.z*vShape.w;
float phase=fract(vLocal.y/uDash);
float edge=.6*vMpp/uDash;
float dash=smoothstep(.0,edge,phase)*smoothstep(.6+edge,.6,phase);
dash=max(dash,step(neck,vLocal.y)*vShape.w);
alpha*=dash;
glow*=dash;
}
float total=alpha+glow*(1.-alpha);
if(total<.003)discard;
vec3 mixed=(color*alpha+base*glow*(1.-alpha))/total;
gl_FragColor=vec4(mixed,total*uOpacity*uXray);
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
void main(){
vec3 centre=(modelViewMatrix*vec4(nearSide(uOrigin),1.)).xyz;
vec3 up=normalize((modelViewMatrix*vec4(uDir,.0)).xyz);
vec3 side=sideOf(up,centre);
vec3 lift=normalize(cross(normalize(-centre),side));
float mpp=metresPerPixel(centre);
float grow=max(1.,uMinPx*mpp/uRadius.x);
vec2 radius=uRadius*grow;
vec2 extent=radius+vec2(uPadPx*mpp);
vLocal=position.xy*2.*extent;
vMpp=mpp;
vRadius=radius;
gl_Position=projectionMatrix*vec4(centre+side*vLocal.x+lift*vLocal.y,1.);
}
`;

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec4 uOutline;
uniform float uThicknessPx;
uniform float uOutlinePx;
uniform float uGlow;
uniform float uGlowPx;
uniform float uPadPx;
uniform float uXray;
uniform float uFront;
uniform float uOpacity;
varying vec2 vLocal;
varying float vMpp;
varying vec2 vRadius;
void main(){
if(uFront>=.0&&(vLocal.y<.0?1.:.0)!=uFront)discard;
vec2 q=vLocal/vRadius;
float size=max(length(q),1e-4);
float gradient=max(length(q/vRadius)/size,1e-4);
float distancePx=abs((size-1.)/gradient)/vMpp-.5*uThicknessPx;
float body=smoothstep(.6,-.6,distancePx);
float inner=smoothstep(-uOutlinePx+.6,-uOutlinePx-.6,distancePx);
vec3 color=mix(uOutline.rgb,uColor,inner);
float alpha=body*mix(uOutline.a,1.,inner);
float glow=uGlow*exp(-max(distancePx,.0)/uGlowPx)*(1.-body)*smoothstep(uPadPx,.45*uPadPx,distancePx);
float total=alpha+glow*(1.-alpha);
if(total<.003)discard;
vec3 mixed=(color*alpha+uColor*glow*(1.-alpha))/total;
gl_FragColor=vec4(mixed,total*uOpacity*uXray);
#include <colorspace_fragment>
}
`;
