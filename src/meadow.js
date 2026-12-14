import * as THREE from 'three'
import { createSakura } from './sakura.js'
import { createCopse } from './copse.js'
import { createStones } from './stones.js'
import { wildflowers } from './wildflowers.js'
import { surfaceMaps, surfaceField, paintGround } from './surface.js'

// Each circuit contains 36 complete strides. Only the world position wraps.
// Character animation and wind have independent, continuous phases.
export const routeLength = 36 * .68 * 3.8
// An independent length means each pass through a bend has different
// groups of plants. Place roots relative to the local verge in the shader.
const plantingLength = routeLength + 17.729
const tau = Math.PI*2
const w = tau/routeLength
export const path = s => -2.9*Math.cos(w*2*s)+.76*Math.sin(w*3*s+.67)
const slope = s => 5.8*w*Math.sin(w*2*s)+2.28*w*Math.cos(w*3*s+.67)
function random(seed) {
  return () => ((seed=(Math.imul(1664525,seed)+1013904223) >>> 0)/4294967296)
}
// A wandering base width for each verge. Loose soil and grass over this
// profile use the continuous distance of the run instead of the lap position.
function ribbon(seed,count) {
  const rand=random(seed)
  const values=Array.from({length:count},()=>rand()*2-1)
  return s=>{
    const at=s*count/routeLength
    const i=Math.floor(at),j=(i%count+count)%count
    const f=at-i
    return THREE.MathUtils.lerp(values[j],values[(j+1)%count],f*f*(3-2*f))
  }
}
const width=ribbon(1821,10)
const edges=[-1,1].map(side=>[ribbon(9412+side*331,22),ribbon(721+side*113,59)])
export function bank(s,side) {
  const [wide,narrow]=edges[side>0?1:0]
  return 1.065+.19*width(s)+.182*wide(s)+.099*narrow(s)
}
const growth=ribbon(1263,24), swath=ribbon(2291,51)
function patch(s,z) {
  return THREE.MathUtils.clamp(.52+.28*growth(s+.76*z)+.18*swath(s-.4*z)+.14*Math.sin(2.7*z+slope(s)*2.),0,1)
}

export function height(s,z) {
  const d=Math.abs(z-path(s))
  const shoulder=.14+.08*Math.sin(w*7*s+z*.67)+.064*Math.cos(w*13*s-z*1.45)
  return shoulder*THREE.MathUtils.smoothstep(d,.77,2.98)+
   (1.12+.88*Math.cos(w*3*s+z*.18)+.61*Math.sin(w*s+z*.51)+.25*Math.cos(w*5*s-z*.44))*THREE.MathUtils.smoothstep(d,1.32,9)+
   THREE.MathUtils.smoothstep(d,8,28)*(1.26+1.12*Math.sin(w*2*s+z*.14))
}

export function follow(camera,runner,t,s,aspect,orbit=0,zoom=0) {
  const a=Math.atan(slope(s))
  const curvature=Math.atan(slope(s+2.2))-Math.atan(slope(s-1.7))
  // The camera travels on its own wider, gentler curve, above the treetops.
  const glide=w*s
  // Leave both wing tips inside the portrait frame at maximum dolly.
  zoom*=THREE.MathUtils.lerp(.69,1,THREE.MathUtils.smoothstep(aspect,.34,.72))
  const close=THREE.MathUtils.smoothstep(zoom,1.1,4.35)
  const rise=.88*Math.sin(glide-.1)+.41*Math.sin(2*glide+.8)
  const height=9.25+rise*(1-.71*close)-zoom*1.45+orbit*orbit*(10-8*close)
  const distance=12.53+.73*Math.cos(glide-.35)*(1-.6*close)-zoom*2
  const swing=.118*Math.sin(glide*2-1.12)+.095*Math.cos(glide+.65)+orbit*(1+1.1*close)
  const cx=-distance*Math.cos(swing),cz=-distance*Math.sin(swing)-path(s)*(.43-.32*close)
  const yaw=Math.atan2(-cz,-cx)+.046*Math.cos(glide+.34)*(1-.9*close)*Math.min(1,aspect)
  const pitch=Math.atan2(height,Math.hypot(cx,cz))-.187-.013*Math.sin(glide*2)-.016*close
  camera.position.set(cx,height,cz)
  camera.lookAt(cx+Math.cos(yaw),height-Math.tan(pitch),cz+Math.sin(yaw))
  runner.rotation.order='ZYX'
  runner.rotation.z=-Math.atan(.155)
  runner.rotation.y=-a
  runner.rotation.x=curvature*.28
  return yaw
}

const terrain=/* glsl */`
  uniform float travel,t,center,stepPhase;
  uniform vec2 dir;
  uniform sampler2D field;
  const float len=${routeLength.toFixed(5)};
  const float rate=6.2831853/len;
  float path(float s){return -2.9*cos(rate*2.*s)+.76*sin(rate*3.*s+.67);}
  float height(float s,float z,float d){
    float shoulder=.14+.08*sin(rate*7.*s+z*.67)+.064*cos(rate*13.*s-z*1.45);
    return shoulder*smoothstep(.77,2.98,d)+
      (1.12+.88*cos(rate*3.*s+z*.18)+.61*sin(rate*s+z*.51)+.25*cos(rate*5.*s-z*.44))*smoothstep(1.32,9.,d)+
      smoothstep(8.,28.,d)*(1.26+1.12*sin(rate*2.*s+z*.14));
  }
  float curve(float x){float r=max(0.,x-5.);return -.155*x-.00215*r*r;}
  ${surfaceField}
  vec3 haze(vec3 c,float x){
    return mix(c,vec3(.69,.83,.92),smoothstep(9.,60.,x)*.81);
  }
`

function ground(u){
  const geo=new THREE.PlaneGeometry(1,1,200,238)
  const pos=geo.attributes.position
  // Concentrate tessellation around the path and camera.
  for(let i=0;i<pos.count;i++){
    const v=pos.getY(i)+.5, z=pos.getX(i)*2
    pos.setXYZ(i,-19+v*31+58*v*v,0,16*z+84*z*z*z)
  }
  const material=new THREE.ShaderMaterial({
    uniforms:u, side:THREE.DoubleSide,
    vertexShader:terrain+`
    varying vec2 pos;
    void main(){
      pos=position.xz;
      float s=pos.x+travel,z=pos.y+center;
      vec3 p=vec3(pos.x,height(s,z,abs(z-path(s)))+curve(pos.x)-.006,pos.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:terrain+`
    varying vec2 pos;
    uniform sampler2D mask;
    ${paintGround}
    void main(){
      vec3 c=painted(pos);
      vec2 local=vec2(dot(pos,dir),dot(pos,vec2(-dir.y,dir.x)));
      vec2 delta=(local-vec2(-.22,.31))*vec2(1.88,1.7);
      float shadow=.11*exp(-dot(delta,delta)*2.)+.14*exp(-dot(local,local)*8.);
      if(max(abs(pos.x),abs(pos.y))<2.) {
        vec2 uv=pos*.25+.5;
        float coverage=0.;
        for(int i=-1;i<=1;i++)
          for(int j=-1;j<=1;j++)
            coverage+=texture2D(mask,uv+vec2(float(i),float(j))*.0048).r;
        shadow+=coverage*.054;
      }
      vec2 contact=(local-vec2(.30-3.8*mod(stepPhase,.34),step(.34,stepPhase)*.152-.076))*vec2(4.6,7.6);
      shadow+=.19*exp(-dot(contact,contact))*(1.-smoothstep(.13,.24,mod(stepPhase,.34)));
      c=mix(c,vec3(.24,.21,.31),min(.76,shadow));
      gl_FragColor=vec4(pow(max(vec3(0.),haze(c,pos.x)),vec3(2.18)),1.);
      #include <colorspace_fragment>
    }`
  })
  const mesh=new THREE.Mesh(geo,material)
  mesh.frustumCulled=false
  return mesh
}

function plants(u,vertices,indices,roots,shapes,body){
  const geo=new THREE.InstancedBufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geo.setAttribute('root',new THREE.InstancedBufferAttribute(new Float32Array(roots),4))
  geo.setAttribute('shape',new THREE.InstancedBufferAttribute(new Float32Array(shapes),4))
  const mat=new THREE.ShaderMaterial({
    uniforms:u,side:THREE.DoubleSide,
    vertexShader:terrain+`
      attribute vec4 root,shape;
      uniform float plantingTravel;
      varying vec3 colorV;
      void main(){
        const float plantLoop=${plantingLength.toFixed(5)};
        float x=mod(root.x-plantingTravel+21.,plantLoop)-21.;
        if(x>33. || x< -17.){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float station=x+travel;
        float gap=abs(root.y)-1.;
        float across=sign(root.y)*(bankAt(station,root.y)+gap);
        float z=path(station)+across;
        vec3 p=vec3(x,height(station,z,abs(across))+curve(x)-.011,z-center);
        float fade=1.-smoothstep(21.,33.,x);
        vec4 proj=projectionMatrix*viewMatrix*vec4(p,1.);
        if(proj.w<=0. || any(greaterThan(abs(proj.xy),vec2(proj.w+2.2)))){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec2 q=fieldAt(p.xz);
        vec4 wash=fieldLight(q);
        vec4 tuft=tuftMap(q,wash);
        float rush=breeze(q);
        float gust=1.76*(rush-.5)+.36*sin(root.x*1.6+root.y*2.6+t*3.+tuft.r)
          +.21*sin(t*2.5+root.y*3.+shape.x*6.283);
        vec2 wind=texture2D(field,proj.xy/proj.w*.5+.5).xy;
        float h=root.z*fade*(.71+.55*tuft.b);
        float light=sunshine(wash,tuft);
        float shadow=shade(p.xz,light);
        vec3 c;
        ${body}
        c=mix(c,c*vec3(.447,.616,.797)+vec3(.018,.017,.064),shadow);
        colorV=pow(max(vec3(.0),haze(c,x)),vec3(2.18));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 colorV;
      void main(){
        gl_FragColor=vec4(colorV,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new THREE.Mesh(geo,mat)
  mesh.frustumCulled=false
  return mesh
}
function grass(u,seed){
  const rand=random(seed^827)
  const verts=[],indices=[],root=[],shape=[]
  for(let i=0;i<4;i++){
    const k=verts.length/3, d=(i-1.5)*.65
    verts.push(-.5,0,d,.5,0,d,-.28,.54,d,.28,.54,d,0,1,d)
    indices.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4)
  }
  for(let i=0;i<64500;i++){
    const x=rand()*plantingLength
    const side=rand()<.5?-1:1
    const gap=i<14600?rand()*1.85-.49:i<40000?rand()*5.5:rand()*17.5
    const z=path(x)+side*Math.max(.48,bank(x,side)+gap)
    const growth=patch(x,z)
    const size=(.091+rand()*.296)*(.56+.93*growth)
    root.push(x,side*(1+gap),size,(.013+.027*rand())*(gap>5?1.62:1))
    shape.push(rand(),rand(),rand(),rand())
  }
  return plants(u,verts,indices,root,shape,`
    float s=position.y, blade=position.z;
    float edge=verge(gap,wash,tuft)+.32*(shape.w-.5);
    float grow=.33*smoothstep(-.26,.18,edge)+.67*smoothstep(.02,.74,edge);
    float flick=fract(shape.z*7.33+blade*(2.13+shape.y));
    float span=root.w*(.58+.7*flick)*grow;
    h*=grow*(.68+.53*flick)*(1.-.17*abs(blade));
    float bend=(shape.x-.57)*.8+blade*(.33+.29*shape.w)+.26*(flick-.5);
    p.z+=position.x*span+blade*span*.76+h*s*(bend+s*(-.21+.53*gust+wind.x*2.65));
    p.y+=h*s*(1.+s*(wind.y*.52-abs(gust)*.116-.19*abs(bend)));
    p.x+=blade*(shape.w-.5)*.115+h*(.45*shape.z-.16)*s;
    float sun=.63*light+.14*shape.y+.12*tuft.g+.11*flick;
    vec3 low=mix(vec3(.03,.244,.239),vec3(.408,.66,.162),sun);
    vec3 tip=mix(vec3(.141,.572,.427),vec3(.936,.976,.32),sun);
    tip+=vec3(.16,.084,.085)*smoothstep(.67,.96,rush*.45+shape.w*.55);
    tip+=vec3(.18,.075,-.015)*smoothstep(.53,.72,.54*wash.b+.46*tuft.a);
    c=mix(low,tip,min(1.,s+.055*shape.z));
    c=mix(c,vec3(.72,.90,.34),smoothstep(2.,23.,x)*.38);
  `)
}
export function createMeadow(scene,flow,mask,seed) {
  const grove=[
    [3.05,7.94,1.0,4],[4.05,-7.31,1.06,6],[14.7,7.5,.86,2],[12.4,-10.4,.85,7],
    [26.7,7.15,.91,1],[32.4,-7,.96,6],[38.2,6.95,.98,3],
    [40.5,-7.13,1.05,4],[54,9.4,1.09,8],[56,-6.16,1.06,3],
    [64,7,1.07,1],[69,8.9,.71,4],[73.7,-10.5,1.02,6],
    [85.7,7.41,1.12,7],[86.5,-7.35,1.1,1]
  ]
  const rand=random(94)
  for(let i=0;i<21;i++){
    const s=i*routeLength/21, d=(13+rand()*13)*(i%2?1:-1)
    grove.push([s,d,.47+rand()*.53,1+i%5])
  }
  const land={path,routeLength,random,height,bank,patch,plantingLength,seed}
  const uniforms={
    mask:{value:mask},travel:{value:0},t:{value:0},field:{value:flow},
    stepPhase:{value:0},dir:{value:new THREE.Vector2()},center:{value:0},plantingTravel:{value:0},
    ...surfaceMaps(grove,land,seed)
  }
  scene.add(ground(uniforms),grass(uniforms,seed),wildflowers(uniforms,plants,land))
  createStones(scene,uniforms,terrain,land)
  createCopse(scene,uniforms,terrain,land)
  const models=new Map()
  const trees=grove.map(([s,d,size,seed],i)=>{
    const level=i<15?0:1, id=level*10+seed
    if(!models.has(id))models.set(id,createSakura(seed,level))
    const original=models.get(id)
    const group=original.clone()
    group.userData.update=original.userData.update
    group.rotation.y=-Math.PI/2+(rand()-.5)*.41
    group.scale.setScalar(size)
    const z=path(s)+d
    const y=height(s,z)-.038
    scene.add(group)
    return {group,s,y,z,size}
  })
  return (time,travel)=>{
    const base=path(travel)
    uniforms.travel.value=travel
    uniforms.center.value=base
    uniforms.t.value=time
    uniforms.stepPhase.value=(time+.599)%.68
    uniforms.dir.value.set(1,slope(travel)).normalize()
    const distance=time*3.8
    uniforms.plantingTravel.value=distance%plantingLength
    uniforms.meters.value=distance%32
    uniforms.block.value=Math.floor(distance/32)%256
    for(const {group,s,y,z,size} of trees){
      const x=(s-travel+routeLength+22)%routeLength-22
      group.position.x=x
      group.position.y=y-.155*x-.00215*Math.max(0,x-5)**2
      group.position.z=z-base
      group.visible=x>-20 && x<68
      group.scale.setScalar(size*(1-THREE.MathUtils.smoothstep(x,23,57)))
      if(group.visible)group.userData.update(time)
    }
  }
}
