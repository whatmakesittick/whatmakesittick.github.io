export const STREAM_VERTEX = /* glsl */ `
#define DISCS 6
uniform vec2 uViewport;
uniform float uWidthPx;
uniform vec3 uCentre[DISCS];
uniform vec3 uAxis[DISCS];
uniform vec3 uPerp[DISCS];
uniform vec3 uFlow[DISCS];
uniform float uRadius;
uniform vec2 uReach;
uniform float uGround;
uniform float uTimeScale;
uniform float uSpeed;
uniform vec3 uWing;
uniform float uCalm;
attribute vec4 aLine;
attribute vec4 aWing;
varying float vTime;
varying float vFade;
varying float vAcross;
varying float vPhase;
varying float vSpread;
vec4 discPoint(float a){
int d=int(aLine.x+.5);
vec3 c=uCentre[d];
vec3 n=uAxis[d];
vec3 f=uFlow[d];
vec3 u=normalize(cross(n,abs(n.y)>.9?vec3(.0,.0,1.):vec3(.0,1.,.0)));
vec3 r=cos(aLine.y)*u+sin(aLine.y)*cross(n,u);
float x=a/uRadius;
float k=f.x+2.*f.y;
float t=uRadius*(log((k*exp(2.*x)+f.x)/(k+f.x))/(2.*k)-log((k+f.x*exp(-2.*x))/(k+f.x))/(2.*f.x));
float shrink=sqrt((f.x+f.y)/(f.x+f.y*(1.+tanh(max(x,-.5)))));
vec3 p=c-n*a+r*(uRadius*aLine.z*shrink)+uPerp[d]*t;
float dip=max(.0,uGround+.7-p.y);
vec2 away=p.xz-c.xz;
away=length(away)>.001?normalize(away):r.xz;
p.y+=dip-.7*(1.-exp(-dip/.7));
p.xz+=away*dip*1.3;
vSpread=smoothstep(.3,3.,dip);
vFade=f.z*(1.-smoothstep(2.5,5.,length(uPerp[d])*t));
return vec4(p,t);
}
vec4 wingPoint(float s){
float c=aWing.y;
float o=aLine.y;
float top=step(.0,o);
float x=aWing.x+c*(2.6-8.6*s);
float xi=(aWing.x-x)/c;
float near=exp(-abs(o)/(.9*c));
float thick=sign(o)*near*mix(.9,1.6,top)*aWing.w*exp(-pow((xi-.3)/.45,2.));
float lift=-tan(uWing.x)*c*mix(1.,near,.4)*log(1.+exp(2.5*(xi-.6)))/2.5;
float lead=uWing.y*near*c*smoothstep(-.2,1.1,xi)*mix(-.5,1.,top);
vSpread=.0;
vFade=uWing.z;
return vec4(x,aWing.z+o+thick+lift,aLine.x,(aWing.x+2.6*c-x-lead)/uSpeed);
}
void main(){
float s=position.y;
bool wing=aWing.y>.0;
float a=mix(-uReach.x,uReach.y,s);
vec4 ahead=wing?wingPoint(s+.01):discPoint(a+.05);
vec4 here=wing?wingPoint(s):discPoint(a);
float front=smoothstep(-.4,.4,modelViewMatrix[2].z*(wing?aLine.x:uCentre[int(aLine.x+.5)].z));
vFade*=smoothstep(.0,.12,s)*smoothstep(1.,.72,s)*(1.-uCalm*max(front,wing?.0:.45));
vTime=here.w*uTimeScale;
vPhase=aLine.w;
vAcross=position.x;
vec3 p=(modelViewMatrix*vec4(here.xyz,1.)).xyz;
vec3 side=cross((modelViewMatrix*vec4(ahead.xyz,1.)).xyz-p,normalize(-p));
float size=length(side);
side=size>1e-6?side/size:vec3(.0,1.,.0);
float mpp=2.*max(-p.z,.01)/(projectionMatrix[1][1]*max(uViewport.y,1.));
gl_Position=projectionMatrix*vec4(p+side*position.x*uWidthPx*(1.+2.5*vSpread)*mpp,1.);
}
`;

export const STREAM_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uLook;
uniform float uClock;
varying float vTime;
varying float vFade;
varying float vAcross;
varying float vPhase;
varying float vSpread;
void main(){
float cycle=fract((uClock-vTime)/1.2+vPhase);
float pulse=smoothstep(.0,.05,cycle)*pow(max(.0,1.-cycle/.6),2.);
float across=vAcross*vAcross;
float body=exp(-10.*across)+uLook.y*exp(-2.5*across);
float alpha=(.45+.55*pulse)*body*vFade*(1.-.65*vSpread*(1.-pulse))*uLook.x;
if(alpha<.004)discard;
gl_FragColor=vec4(uColor*(1.+uLook.z*pulse),alpha);
#include <colorspace_fragment>
}
`;
