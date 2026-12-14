import * as THREE from 'three'

function makeMap(bytes,width,height,format,repeatY=false) {
  const map=new THREE.DataTexture(bytes,width,height,format)
  map.wrapS=THREE.RepeatWrapping
  if(repeatY)map.wrapT=THREE.RepeatWrapping
  map.magFilter=THREE.LinearFilter
  map.minFilter=height>1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  map.generateMipmaps=height>1
  map.needsUpdate=true
  return map
}

// Project clusters of blossom onto the hillside once. The shader breaks
// up their edges and opens little gaps of sunlight through the canopy.
function canopyMap(grove,{random,routeLength,path}){
  const W=1024,H=512,sx=W/routeLength,sz=H/48
  const pixels=new Uint8Array(W*H)
  const rand=random(19472)
  function dab(s,z,a,b,strength){
    const x=s*sx-.5,y=z*sz+H/2-.5
    const w=a*sx,h=b*sz
    for(let j=Math.max(0,Math.floor(y-h));j<=Math.min(H-1,y+h);j++){
      const t=((j-y)/h)**2
      for(let i=Math.floor(x-w);i<=x+w;i++){
        const r=t+((i-x)/w)**2
        if(r>=1)continue
        const k=j*W+((i+W)%W)
        pixels[k]=Math.max(pixels[k],strength*Math.min(1,1.66*(1-r))*255)
      }
    }
  }
  for(const [s,offset,scale] of grove){
    const z=path(s)+offset
    const x=s-1.39*scale,y=z+2.49*scale
    dab(s,z,1.17*scale,1.07*scale,.75)
    dab(x,y,3.7*scale,4.45*scale,.83)
    for(let i=0;i<32;i++){
      const a=rand()*Math.PI*2,rad=Math.sqrt(rand())
      const r=(.58+1.37*rand())*scale
      dab(x+2.73*rad*Math.cos(a)*scale,y+3.77*rad*Math.sin(a)*scale,r,r*(.8+.48*rand()),.61+.38*rand())
    }
  }
  return makeMap(pixels,W,H,THREE.RedFormat)
}

export function surfaceMaps(grove,land,seed) {
  const rand=land.random(seed)
  const grains=new Uint8Array(256*256*4)
  for(let i=0;i<grains.length;i++)grains[i]=256*rand()
  const profile=new Uint8Array(1024*2)
  for(let i=0;i<1024;i++){
    const s=(i+.5)*land.routeLength/1024
    profile[2*i]=Math.round(127.5*land.bank(s,-1))
    profile[2*i+1]=Math.round(127.5*land.bank(s,1))
  }
  return {
    pigments:{value:makeMap(grains,256,256,THREE.RGBAFormat,true)},
    profile:{value:makeMap(profile,1024,1,THREE.RGFormat)},
    canopy:{value:canopyMap(grove,land)},
    meters:{value:0}, block:{value:0}
  }
}

export const surfaceField=/* glsl */`
  uniform sampler2D pigments,profile,canopy;
  uniform float meters,block;

  // Each layer has a distinct scale and orientation. Split the distance
  // every 32 m to keep fine grain stable in a long-running browser tab.
  // The basis vectors use multiples of 1/32, making a block shift exact.
  vec4 flecks(vec2 p,vec2 axis){
    vec2 origin=mod(block*32.*axis,256.);
    vec2 q=mat2(axis,vec2(-axis.y,axis.x))*p;
    return texture2D(pigments,(q+origin)/256.);
  }
  vec2 fieldAt(vec2 pos){return pos+vec2(meters,center);}

  float wave(vec2 p){
    return flecks(vec2(mod(p.x-travel+21.,len)-21.+meters,p.y),vec2(.28125,-.15625)).r;
  }
  float shade(vec2 pos,float sun){
    vec2 q=fieldAt(pos);
    vec4 branches=flecks(q,vec2(.9375,1.03125));
    vec2 uv=(pos+vec2(travel,center)+.52*(branches.xy-.5))/vec2(len,48.)+vec2(0.,.5);
    float density=texture2D(canopy,uv).r*(1.-smoothstep(21.,24.,abs(q.y)));
    float veil=smoothstep(.13,.83,density+.31*(branches.z-.5));
    return veil*(.88-.4*smoothstep(.54,.87,.36*sun+.64*branches.w));
  }
  float bankAt(float s,float side){
    vec2 width=texture2D(profile,vec2(s/len,.5)).rg*2.;
    return side<0.?width.x:width.y;
  }
  float verge(float gap,vec4 wash,vec4 tufts) {
    return gap+.61*(wash.g-.5)+.39*(tufts.r-.5);
  }
  vec4 fieldLight(vec2 q){
    return flecks(q,vec2(.125,-.09375));
  }
  vec4 tuftMap(vec2 q, vec4 wash){
    return flecks(q+1.3*wash.xy,vec2(.625,.34375));
  }
  float sunshine(vec4 wash,vec4 tuft){
    float value=.63*wash.r+.23*wash.a+.14*tuft.g;
    return smoothstep(.15,.82,value);
  }
  float breeze(vec2 q) {
    return flecks(q+vec2(.85,-1.18)*t,vec2(.28125,.15625)).b;
  }
`

export const paintGround=/* glsl */`
  vec3 painted(vec2 pos){
    vec2 q=fieldAt(pos);
    float across=q.y-path(pos.x+travel);
    float distant=smoothstep(10.,44.,pos.x);
    vec4 wash=fieldLight(q);
    vec4 tuft=tuftMap(q,wash);
    vec2 p=q+.62*(tuft.zw-.5)+.3*wash.ba;
    vec4 chips=flecks(p,vec2(1.03125,-2.625));
    vec2 scuff=q+.096*(chips.xy-.5)+.075*tuft.zw;
    vec4 stroke=flecks(scuff,vec2(8.34375,2.09375));
    vec4 dust=flecks(scuff,vec2(21.3125,-9.15625));
    float openings=smoothstep(.59,.728,.51*chips.b+.29*stroke.g+.2*tuft.z);
    float shadeMask=shade(pos,.55*chips.y+.45*stroke.a)*(1.-.63*openings);
    float sun=sunshine(wash,tuft);
    float swath=.45*tuft.b+.28*chips.b+.17*stroke.g+.1*dust.r;
    float breezeMask=smoothstep(.55,.88,breeze(q)+.16*(swath-.5));

    // Broad pools of warm and cool greens. The smaller broken brush marks
    // ride the warped coordinates instead of following the road centre.
    vec3 turf=mix(vec3(.076,.408,.302),vec3(.642,.829,.251),.79*sun+.21*swath);
    turf+=vec3(.093,.069,.016)*smoothstep(.49,.62,swath);
    turf-=vec3(.091,.072,.011)*(1.-smoothstep(.23,.43,swath));
    turf+=vec3(.083,.061,.034)*breezeMask+vec3(.105,.082,.037)*(stroke.a-.5);
    turf+=vec3(.12,.066,-.036)*smoothstep(.53,.75,wash.b*.54+tuft.a*.46);
    turf=mix(turf,vec3(.614,.785,.371),.38*distant);

    // Worn earth has a light foot-worn core, patches of compacted clay,
    // irregular margins and the occasional pocket of loose grit.
    float gap=abs(across)-bankAt(pos.x+travel,across);
    float boundary=verge(gap,wash,tuft)+.15*distant;
    float edge=boundary+.36*(chips.r-.5)+.23*(stroke.r-.5)+.12*(dust.r-.5);
    edge=min(edge,abs(across)-.604);
    float blend=smoothstep(-.21,.145,edge);
    float lane=across+.33*(wash.b-.5)+.21*(tuft.x-.5);
    float worn=1.-smoothstep(.065,.89,abs(lane)+.24*(swath-.5));
    float clay=.42*tuft.a+.31*chips.g+.2*stroke.g+.07*dust.g;
    float pigment=.5*clay+.2*wash.g+.22*worn+.08*swath;
    vec3 soil=mix(vec3(.653,.423,.323),vec3(1.,.923,.729),smoothstep(.03,.88,pigment));
    float crust=.46*chips.a+.38*stroke.z+.16*dust.z;
    soil+=vec3(.086,.080,.058)*smoothstep(.53,.61,crust);
    soil-=vec3(.072,.078,.064)*(1.-smoothstep(.28,.35,crust));
    soil+=vec3(.061,.064,.046)*(dust.a-.5);
    float grit=smoothstep(.68,.88,dust.g)*smoothstep(.42,.72,chips.g);
    soil-=vec3(.19,.17,.11)*grit*(1.-distant);
    float rim=smoothstep(-.45,.03,edge);
    soil=mix(soil,vec3(.556,.477,.278),.55*rim);
    float growth=smoothstep(.48,.7,swath)*smoothstep(-.51,-.04,edge);
    vec3 c=mix(soil,turf,max(blend,growth*.84));
    vec3 coolShade=c*vec3(.52,.622,.804)+vec3(.028,.013,.066);
    return mix(c,coolShade,shadeMask);
  }
`
