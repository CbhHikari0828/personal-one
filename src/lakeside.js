import * as THREE from 'three'
import { createHamlet } from './hamlet.js'

// A small group of sailboats on independent courses. Local +X is the bow.
function sailboats(){
  const vertices=[],colors=[],index=[],sailing=[]
  const paint=new THREE.Color()
  for(const [x,z,scale,speed,phase] of [
    [17,189,1.03,.102,.64], [-110,127,.72,.081,3.12],
    [-304,134,.84,.099,2.32], [321,215,1.18,.054,5.34],
    [276,103,.59,.16,-1.91], [-228,295,1.09,.051,3.91]
  ]){
    function face(color,...points){
      const start=vertices.length/3
      paint.set(color)
      for(const p of points){
        vertices.push(...p.map(v=>v*scale))
        colors.push(...paint.toArray())
        sailing.push(x,z,phase,speed)
      }
      for(let i=2;i<points.length;i++)index.push(start,start+i-1,start+i)
    }
    face('#304c65',[-7,1.6,0],[-4.8,0,0],[5.5,0,0],[8.5,2.1,0])
    face('#fff2d1',[-7,1.6,.3],[-6.6,1,.3],[7,1.3,.3],[8.5,2.1,.3])
    face('#9e694e',[-.3,1,0],[.25,1,0],[.14,18.4,0],[-.2,18.4,0])
    face('#ed6e46',[0,18,0],[-4,17.4,0],[0,16.75,0])
    face('#fffeeb',[-.46,3.2,.25],[-.35,17.2,.2],[-5.3,3.4,1.9])
    face('#d6e4f0',[-5.3,3.4,1.9],[-.35,17.2,.2],[-8.2,4.3,.3])
    face('#fff8dd',[.4,3,.2],[.42,15.5,.2],[6.92,3.7,1.5])
    face('#d9faff',[-23,.09,5],[-5,.08,0],[6,.09,0])
    face('#c0e9f7',[-19,.07,-5],[-4,.07,0],[6,.08,0])
  }
  const geo=new THREE.BufferGeometry()
  geo.setIndex(index)
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.setAttribute('course',new THREE.Float32BufferAttribute(sailing,4))
  return geo
}

// A second, kilometre-scale perspective projection fits the far shore
// behind the finite meadow, without losing precision near the runner.
export function createLakeside(scene,uniforms) {
  const harbor=createHamlet(),boats=sailboats()
  for(const reflection of [true,false])for(const afloat of [false,true]) {
    const material=new THREE.ShaderMaterial({
      uniforms,vertexColors:true,side:THREE.DoubleSide,forceSinglePass:true,
      transparent:reflection,depthWrite:!reflection,
      vertexShader:/* glsl */`
        uniform float ratio,shore,t,pan,night;
        ${afloat?'attribute vec4 course;':'attribute float lantern;'}
        varying vec3 tint;
        varying float waterLevel,lamp;
        const float mirror=${reflection?'-1.':'1.'};
        void main(){
          vec3 p=position;
          tint=color;
          lamp=0.;
          ${afloat?`
            float angle=course.z+t*course.w;
            float tack=cos(angle);
            p.x*=.74+.26*abs(tack);
            p.x+=p.y*(.036*sin(t*1.43+course.x)+.072*tack);
            p.x+=course.x+48.*sin(angle);
            p.z+=course.y+21.*cos(angle);
            tint=mix(tint,vec3(.38,.65,.82),.09);
          `:`
            p.x+=93.;
            tint=mix(tint,vec3(.274,.559,.837),.225);
            lamp=lantern;
            tint=mix(tint,vec3(1.,.72,.39),lamp*night);
          `}
          waterLevel=p.y;
          p.y*=mirror;
          float w=974.-p.z;
          vec2 screen=vec2((p.x-pan*974.)/w/ratio,.5-shore+(p.y-.16*p.z)/w);
          // Reserve the last portion of the depth buffer for this vista.
          float depth=${afloat?'.99978-.00000035*p.z':'.99989-.0000038*p.z'};
          gl_Position=vec4(2.*screen,depth,1.)*w;
        }`,
      fragmentShader:/* glsl */`
        uniform float t;
        varying vec3 tint;
        varying float waterLevel,lamp;
        void main(){
          if(waterLevel<0.)discard;
          ${reflection?`
            float line=sin(2.3*gl_FragCoord.y+1.61*t+.036*gl_FragCoord.x);
            float fade=(1.-smoothstep(.1,22.,waterLevel))*(.19+.1*line);
            gl_FragColor=vec4(mix(tint,vec3(.061,.25,.47),.34),fade);
          `:`
            gl_FragColor=vec4(tint,1.-lamp);
          `}
          #include <colorspace_fragment>
        }`
    })
    const mesh=new THREE.Mesh(afloat?boats:harbor,material)
    mesh.name=(afloat?'Sailboats':'Lakeside')+(reflection?' reflection':'')
    mesh.frustumCulled=false
    mesh.renderOrder=afloat?-86:-87
    scene.add(mesh)
  }
}

