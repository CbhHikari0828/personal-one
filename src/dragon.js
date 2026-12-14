import * as THREE from 'three'
import { makeWings } from './fin-wings.js'

const TAU = Math.PI*2
const {sin, cos} = Math
const vec = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z)

// A continuous tapered sweep keeps the scale pattern attached to the tail
// as it sways. The last vertex of each section repeats the seam at u=1.
function sweep(parent, rows, sides, horn) {
  const geo=new THREE.BufferGeometry()
  const count=(rows+1)*(sides+1)
  const position=new THREE.BufferAttribute(new Float32Array(3*count),3)
  if(!horn)position.setUsage(THREE.DynamicDrawUsage)
  const uv=new THREE.BufferAttribute(new Float32Array(2*count),2)
  const triangles=[]
  for(let i=0;i<=rows;i++)for(let j=0;j<=sides;j++){
    const a=i*(sides+1)+j
    uv.setXY(a,j/sides,i/rows)
    if(i && j) triangles.push(a-sides-2,a-sides-1,a,a-sides-2,a,a-1)
  }
  geo.setAttribute('position',position)
  geo.setAttribute('uv',uv)
  geo.setIndex(triangles)
  const surface=new THREE.ShaderMaterial({
    defines:horn?{HORN:1}:{},
    vertexShader:`
      varying vec3 n;
      varying vec2 coord;
      void main() {
        n=normalMatrix*normal;
        coord=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n;
      varying vec2 coord;
      float line(float v,float width){
        float pixel=max(.001,fwidth(v));
        float d=abs(fract(v+.5)-.5);
        return (1.-smoothstep(max(0.,width-.45*pixel),width+pixel*.58,d))*(1.-smoothstep(.22,.88,pixel));
      }
      void main(){
        vec3 norm=normalize(n);
        float lit=dot(norm,vec3(-.446,.781,.436));
        float light=.56*smoothstep(-.18,.18,lit)+.44*smoothstep(.43,.75,lit);
        vec3 c=mix(vec3(.31,.241,.495),vec3(1.,.984,1.),light);
        #ifdef HORN
          float v=coord.y*8.;
          float rings=line(v,.04);
          float tile=line(coord.x*7.+.16*sin(3.14159*v),.031);
          c*=1.-.12*tile-.41*rings;
          c+=.08*line(v-.1,.064);
        #else
          float u=coord.x*6.;
          float v=coord.y*17.;
          float crossA=line(u+v+.085*cos(6.283*u),.024);
          float crossB=line(u-v-.085*cos(6.283*u),.024);
          c*=1.-.39*max(crossA,crossB);
          c+=vec3(.08,.067,.04)*line(u+v+.1,.13);
        #endif
        c*=.74+.26*smoothstep(.0,.48,norm.z);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const outline=new THREE.ShaderMaterial({
    side:THREE.BackSide,
    vertexShader:`
      void main(){
        vec3 p=position+normal*(${horn?'.0038':'.0046'}*(1.-smoothstep(.93,1.,uv.y)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      void main(){
        gl_FragColor=vec4(.016,.008,.034,1.);
        #include <colorspace_fragment>
      }`
  })
  for(const material of [surface,outline]){
    const mesh=new THREE.Mesh(geo,material)
    mesh.frustumCulled=false
    parent.add(mesh)
  }
  const axis=horn ? vec(1,0,0) : vec(0,1,0)
  const tangent=vec(),radial=vec(),across=vec()
  const sections=Array.from({length:rows+1},()=>({p:vec(),up:vec(),radius:0}))
  const profile=Array.from({length:sides+1},(_,k)=>[cos(TAU*k/sides),sin(TAU*k/sides)])
  const normal=vec()
  function reshape(evalRow){
    for(let i=0;i<=rows;i++)evalRow(sections[i],i/rows)
    for(let i=0;i<=rows;i++){
      const row=sections[i]
      const p=row.p
      tangent.subVectors(sections[Math.min(rows,i+1)].p,sections[Math.max(0,i-1)].p).normalize()
      across.crossVectors(tangent,axis).normalize()
      radial.crossVectors(across,tangent).normalize()
      row.up.copy(radial)
      for(let j=0;j<=sides;j++){
        const a=profile[j][0]*row.radius,b=profile[j][1]*row.radius
        position.setXYZ(i*(sides+1)+j,p.x+radial.x*a+across.x*b,p.y+radial.y*a+across.y*b,p.z+radial.z*a+across.z*b)
      }
    }
    position.needsUpdate=true
    geo.computeVertexNormals()
    const norms=geo.attributes.normal
    for(let i=0;i<=rows;i++){
      const a=i*(sides+1), b=a+sides
      normal.set(norms.getX(a)+norms.getX(b),norms.getY(a)+norms.getY(b),norms.getZ(a)+norms.getZ(b)).normalize()
      norms.setXYZ(a,normal.x,normal.y,normal.z)
      norms.setXYZ(b,normal.x,normal.y,normal.z)
    }
  }
  return {reshape,sections}
}

function makeHorns(head,curve){
  const shape=[
    [-.024,.032,.080,.025],[-.024,.057,.109,.048],[-.030,.089,.122,.042],
    [-.031,.121,.116,.032],[-.024,.149,.103,.024],[-.011,.174,.098,.017],
    [.005,.202,.106,.011],[.022,.224,.125,.0003]
  ]
  for (const side of [-1,1]){
    const horn=sweep(head,80,18,true)
    horn.reshape((row,u)=>{
      const [x,y,z,r]=curve(shape,u*(shape.length-1))
      row.p.set(x,y,side*z)
      // Low sawtooth ridges between the eight bands of each horn.
      row.radius=r*(1+.104*Math.pow(1-(u*8)%1,3))
    })
  }
}

function makeTail(pelvis,material,part,curve){
  const {reshape,sections}=sweep(pelvis,80,24,false)
  // The root follows the waist. Motion at the tip lags the supporting leg.
  const spine=[
    [-.082,.031,.026,.068],[-.29,.028,.124,.109],[-.52,-.024,.28,.116],
    [-.72,-.153,.437,.105],[-.916,-.262,.508,.092],[-1.144,-.341,.49,.078],
    [-1.32,-.375,.357,.061],[-1.414,-.376,.186,.041],[-1.402,-.353,.043,.024],
    [-1.303,-.302,-.012,.011],[-1.24,-.28,.041,.0002]
  ]
  const scales=part(pelvis,material)
  const pearl=['#fffaff','#a599cd']
  // Backward-facing points grow progressively smaller along the dorsal line.
  for(let i=9;i<=61;i+=5){
    const radius=.045*(1-i/82)
    scales.surface(6,8,pearl,u=>{
      const row=sections[i]
      const p=row.p, q=sections[i+4].p
      const crest=row.radius*(.62+.58*sin(u*2.4))
      const r=radius*(1-u)
      return a=>[
        p.x+(q.x-p.x)*u+row.up.x*crest,
        p.y+(q.y-p.y)*u*.42+row.up.y*crest+cos(a)*r,
        p.z+(q.z-p.z)*u+row.up.z*crest-sin(a)*r
      ]
    },true,null,.0016)
  }
  const dorsal=scales.finish()
  return t=>{
    reshape((row,u)=>{
      const [x,y,z,r]=curve(spine,u*(spine.length-1))
      const wave=2.96*t-u*4.37
      const second=5.41*t-u*7.52
      const bias=.17*sin(1.38*t-.85*u)+.105*sin(wave)
      const azimuth=bias*u
      const depth=.121*sin(wave-.6)+.065*cos(second)+.072*sin(t*1.07)
      row.p.set(x*cos(azimuth)+z*sin(azimuth),
                y+u*depth+.026*u*cos(t*TAU/.34-1.41),
                z*cos(azimuth)-x*sin(azimuth)+.19*u*sin(wave+1.6))
      row.radius=r
    })
    dorsal.animate(t)
  }
}

export function whiteDragon({head,torso,pelvis,part,material,curve}){
  makeHorns(head,curve)
  const wings=makeWings(torso)
  const tail=makeTail(pelvis,material,part,curve)
  return time=>{tail(time);wings(time)}
}
