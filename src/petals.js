import * as THREE from 'three'
import { routeLength, bank, height, path } from './meadow.js'

function fallenPetals(uniforms, seed) {
  let state = 84366^seed
  const random = () => ((state = (Math.imul(1664525,state)+1013904223) >>> 0) / 4294967296)
  const jitter = () => random()+random()-1
  const roots=[], shapes=[]
  function lay(s, side, inset, size, angle) {
    s = (s+routeLength)%routeLength
    const z = path(s)+side*(bank(s,side)-inset)
    // Store world-space derivatives of the hillside, separate from the long
    // downhill curve that changes relative to the moving camera.
    const dx = (height(s+.04,z)-height(s-.04,z))/.08
    const dz = (height(s,z+.04)-height(s,z-.04))/.08
    roots.push(s,z,height(s,z)+.004,size)
    shapes.push(dx,dz,angle,random())
  }

  // Loose flecks cross the track. Most stop just short of the grass.
  for(let i=0;i<295;i++) {
    lay(random()*routeLength,random()<.5?-1:1,random()**2*.98-.045,
        .034+.046*random(),random()*Math.PI*2)
  }
  // Wind carries small fans of blossom past the nearest trees. Each fan has
  // a compact core, a broken curved lip and a few lighter strays farther in.
  // Store them over the entire route so successive bends have unique drifts.
  for(const station of [3.8,-5.1,14.1,26.9,-32.6,39.7,-41.3,53.2,-56.8,64.5,69,-74.9,85.6,-87.8]) {
    const side=Math.sign(station)
    const count=1+Math.floor(4*random())
    for(let k=0;k<count;k++) {
      const center=Math.abs(station)+jitter()*3.6
      const length=.33+random()*.94
      const inset=.065+random()**2*.51
      const bend=jitter()*.49, slant=jitter()*.34
      const width=.045+random()*.135
      const n=15+Math.floor(51*random()**1.45)
      for(let i=0;i<n;i++) {
        const u=jitter(), stray=random()<.19
        const d=inset+u*(slant+u*bend)+jitter()*width+(stray?random()*.33:0)
        const angle=side*(slant+2*u*bend)+jitter()*1.3+(random()<.5?Math.PI:0)
        lay(center+u*length,side,d,(.046+.043*random())*(stray?.79:1),angle)
      }
    }
  }

  // Flat petals need only four vertices. Their varying outlines and contact
  // shadows are drawn in the fragment shader in one instanced pass.
  const sheet=new THREE.PlaneGeometry(2.4,2.4)
  const geo=new THREE.InstancedBufferGeometry()
  geo.setIndex(sheet.index)
  geo.setAttribute('position',sheet.attributes.position)
  geo.setAttribute('root',new THREE.InstancedBufferAttribute(new Float32Array(roots),4))
  geo.setAttribute('shape',new THREE.InstancedBufferAttribute(new Float32Array(shapes),4))
  geo.instanceCount=roots.length/4
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader: /* glsl */ `
      attribute vec4 root,shape;
      uniform float travel,centerZ,lap;
      uniform sampler2D field;
      varying vec2 local;
      varying float pigment,opacity;
      void main(){
        float x=mod(root.x-travel+14.,${routeLength.toFixed(6)})-14.;
        if(x < -11. || x > 18.) {
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float r=max(0.,x-5.);
        vec3 p=vec3(x,root.z-.155*x-.00215*r*r,root.y-centerZ);
        vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
        vec2 uv=.5+.5*clip.xy/max(.1,clip.w);
        vec2 wind=texture2D(field,uv).rg;
        // Use the lap under this petal. The camera can cross the route
        // boundary while both the current and next patch are in view.
        float cycle=lap+floor((x+travel-root.x)/${routeLength.toFixed(6)}+.5);
        float drift=fract(.618034*cycle+shape.w+.16*root.x);
        float angle=shape.z+drift*2.1+dot(wind,vec2(3.8,-4.7));
        float c=cos(angle),s=sin(angle);
        local=position.xy;
        pigment=shape.w;
        vec2 q=mat2(c,s,-s,c)*(local.yx*vec2(.57,.31+.135*pigment))*root.w;
        q+=vec2(.19,.082)*(drift-.5);
        p.xz+=q+vec2(-wind.y,wind.x)*.18;
        p.y+=dot(q,shape.xy-vec2(.155+.0043*r,0.))+.19*length(wind);
        opacity=smoothstep(-11.,-8.6,x)*(1.-smoothstep(11.,18.,x))*(.61+.27*pigment)*smoothstep(.04,.28,drift);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 local;
      varying float pigment,opacity;
      void main(){
        vec2 q=local;
        q.x+=(pigment-.5)*.38*q.y*q.y;
        float r=length(q*vec2(1.18-.34*q.y,1.));
        r+=.19*max(0.,1.-abs(q.x)*3.8)*smoothstep(.39,.88,q.y);
        float edge=clamp(fwidth(r)*.47,.09,.46);
        float petal=1.-smoothstep(.94-edge,.94+edge,r);
        vec3 rose=mix(vec3(.91,.19,.37),vec3(1.,.73,.81),pigment);
        rose+=vec3(.035,.14,.11)*q.y;
        float shadow=.26*(1.-smoothstep(.76,1.18,r));
        gl_FragColor=vec4(mix(vec3(.29,.105,.13),rose,petal),max(petal,shadow)*opacity);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new THREE.Mesh(geo,material)
  mesh.frustumCulled=false
  return mesh
}

export function createPetals(scene, flowTexture,seed) {
  let state = 1779
  const random = () => ((state = (Math.imul(1664525,state)+1013904223) >>> 0) / 4294967296)
  const geo = new THREE.InstancedBufferGeometry()
  // A cupped, twisted surface. Even edge-on, the two lobes catch the light.
  const sheet = new THREE.PlaneGeometry(2.4, 2.4, 4, 4)
  const position = sheet.attributes.position
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i)
    position.setZ(i, .13*x*x + .082*y*y + .081*x*y)
  }
  geo.setIndex(sheet.index)
  geo.setAttribute('position', position)

  const base = [], variety = []
  const span = routeLength / 4
  function petal(kind, x, z, size) {
    base.push(kind, x, z, size)
    variety.push(random(), random(), random(), random())
  }
  for (let i = 0; i < 530; i++) {
    petal(0, random()*span, (random()-.5)*9.8, .034 + random()*.058)
  }
  // Keep the original footfall and foreground sequences independent of scatter.
  state = 574181035
  // A few of the petals already lying on the path are caught by each shoe.
  for (let i = 0; i < 18; i++) {
    const count = 1 + Math.floor(3*random())
    for (let j = 0; j < count; j++) {
      petal(2, i, (i % 2 ? -1 : 1) * (.043 + .108*random()), .049 + random()*.032)
    }
  }
  for (let i = 0; i < 45; i++) {
    petal(3, (i+random())*span/45, i % 2 ? -1 : 1, .081 + random()*.086)
  }
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(base), 4))
  geo.setAttribute('detail', new THREE.InstancedBufferAttribute(new Float32Array(variety), 4))
  geo.instanceCount = base.length / 4

  const uniforms = {
    time: { value: 0 }, travel: { value: 0 }, aspect: { value: 1 },
    field: { value: flowTexture }, centerZ: { value: 0 }, lap: { value: 0 }
  }
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 seed, detail;
      uniform float time, travel, aspect;
      uniform sampler2D field;
      varying vec2 local;
      varying vec3 tint;
      varying float opacity, blur, grounded;
      const float tau = 6.283185307;
      const float route = ${routeLength.toFixed(6)};

      mat2 spin(float a) {
        float s = sin(a), c = cos(a);
        return mat2(c,s,-s,c);
      }
      float path(float s) {
        float a = tau*s/route;
        return -2.9*cos(2.*a)+.76*sin(3.*a+.67);
      }

      void main() {
        // All periods divide the route so seeking and crossing the seam agree.
        float loop = time * 3.8 / route;
        float phase = tau*loop;
        float a = phase*(4.+floor(detail.x*5.)) + tau*detail.y;
        float b = phase*(9.+floor(detail.z*8.)) + tau*detail.w;
        float x = mod(seed.y-travel+10., route*.25) - 10.;
        float y = .009, z = seed.z;
        float yaw = detail.w*tau;
        float roll = detail.z*tau;
        float tilt = tau*.25;
        float size = seed.w;
        opacity = 1.;
        grounded = 0.;
        bool nearLens = seed.x > 2.5;

        if (seed.x < .5) {
          float fall = fract(detail.y + loop*(2.+floor(detail.w*3.)));
          float gust = 3.*phase + 8.*tau*seed.y/route;
          x += .55*cos(a) + .18*sin(b);
          y = 10.1*(1.-fall) + .13*sin(a) + .052*cos(b);
          z += .68*sin(a) + .43*sin(gust) + .15*cos(b);
          yaw = 1.4 + 1.26*sin(a);
          tilt = .41 + .87*cos(b);
          roll += a + .45*sin(b);
          opacity = smoothstep(.04, .47, y)*(1.-smoothstep(9.3,10.,y));
        } else if (seed.x < 2.5) {
          float age = mod(time+.599-seed.y*.34+4.55, 18.*.34)-4.55;
          float u = clamp(age/(.44+.42*detail.y), 0., 1.);
          float lift = 4.*u*(1.-u);
          x = .24 - 3.8*age + .12*(detail.w-.5) - (.12+.4*detail.z)*u;
          y += lift*(.13+.265*detail.x)*(1.13-.42*u);
          z += sign(z)*((.18+.49*detail.w)*u + .088*sin(tau*u));
          yaw += u*tau;
          tilt -= lift*(1.64+.44*cos(tau*u));
          roll += u*(tau+detail.x*3.);
          grounded = 1.-smoothstep(.009,.048,y);
        }

        vec3 p = vec3(x, y-.155*x-.00215*pow(max(x-5.,0.),2.), z + path(travel+x) - path(travel));
        vec3 center = (viewMatrix*vec4(p,1.)).xyz;
        if (nearLens) {
          // Sparse close passes, placed in camera space to skirt the silhouette.
          // Each petal still tumbles in 3D and passes the camera at track speed.
          float d = x + 8.58;
          float side = .36 + detail.x*.79;
          center = vec3(seed.z*aspect*(side+.14*sin(a)),
            (detail.z-.5)*1.35 + .125*(d-2.) + .145*sin(b), -d);
          yaw = .69*cos(b);
          tilt = .39 + .74*sin(a);
          roll = a+.53*cos(b);
          opacity = (1.-smoothstep(3.4,4.85,d))*.83;
        }

        if(!nearLens)opacity*=smoothstep(-10.,-8.8,x)*(1.-smoothstep(11.,13.,x));
        float depth = -center.z;
        vec4 clip = projectionMatrix*vec4(center,1.);
        vec2 uv = .5 + .5*clip.xy/max(.01,depth);
        if (depth < .25 || depth > 30. || any(greaterThan(abs(uv-.5),vec2(.67)))) {
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec2 motion = texture2D(field,uv).rg;
        vec2 focal = vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
        center.xy += motion * min(depth,6.) / focal * mix(.23,.055,grounded);
        center.y += grounded * (.16*length(motion)-min(0.,motion.y)*.16);
        roll += dot(motion,vec2(3.8,-4.7));
        tilt += 2.6*motion.y;

        // A little more scattering and a wider penumbra near the virtual lens.
        blur = 1.-smoothstep(.66, nearLens ? 3.65 : 2.27,depth);
        float clear = smoothstep(.06,.31,abs(uv.x-.5)*min(1.6,aspect));
        opacity *= mix(1.,.25+.75*clear,1.-smoothstep(2.3,4.55,depth));
        opacity *= smoothstep(.31,.86,depth)*(1.-smoothstep(23.,30.,depth));
        opacity *= 1.-.22*blur;
        local = position.xy;
        vec3 q = position*vec3(.68,1.,1.)*size*(.55+.22*blur);
        q.xy = spin(roll)*q.xy;
        q.yz = spin(tilt)*q.yz;
        q.xz = spin(yaw)*q.xz;
        center += nearLens ? q : mat3(viewMatrix)*q;
        float glow = .15+.58*detail.x+.19*cos(tilt);
        tint = mix(vec3(1.,.115,.34),vec3(1.,.86,.92),glow);
        tint *= mix(vec3(1.),vec3(.96,.76,.82),grounded);
        gl_Position = projectionMatrix*vec4(center,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 local;
      varying vec3 tint;
      varying float opacity, blur, grounded;

      void main() {
        vec2 p = local;
        p.x += .083*p.y*p.y;
        float r = length(vec2(p.x*(1.15-.39*p.y),p.y));
        r += .205*max(0.,1.-abs(p.x)*3.8)*smoothstep(.42,.92,p.y);
        float feather = .055 + .68*blur;
        float a = 1.-smoothstep(.95-feather,1.0+.18*blur,r);
        vec3 c = tint + (p.y+.28)*vec3(.02,.19,.125);
        c += vec3(.04,.09,.07)*(1.-smoothstep(.0,.11,abs(p.x)))*(1.-blur);
        float shade = .34 * grounded * (1.-smoothstep(.71,1.19,r));
        c = mix(c,vec3(.19,.063,.095),(1.-a)*grounded);
        gl_FragColor = vec4(c,max(a,shade)*opacity);
        #include <colorspace_fragment>
      }
    `
  })
  material.forceSinglePass = true
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = false
  scene.add(fallenPetals(uniforms,seed),mesh)
  return (time, travel, aspect) => {
    uniforms.time.value = time % (routeLength / 3.8)
    uniforms.lap.value = Math.floor(time / (routeLength / 3.8))
    uniforms.travel.value = travel
    uniforms.centerZ.value = path(travel)
    uniforms.aspect.value = aspect
  }
}
