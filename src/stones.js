import * as THREE from 'three'

// Weld the sphere once per resolution, so fractured surfaces can still have
// rounded, weathered edges. Each rock below gets its own set of cutting planes.
function stoneBase(detail) {
  const sphere = new THREE.IcosahedronGeometry(1, detail)
  const vertices = [], faces = [], lookup = new Map()
  const positions = sphere.attributes.position
  for (let i = 0; i < positions.count; ++i) {
    const v = new THREE.Vector3().fromBufferAttribute(positions, i)
    const key = v.toArray().map(a => Math.round(10000 * a)).join('/')
    if (!lookup.has(key)) {
      lookup.set(key, vertices.length)
      vertices.push(v)
    }
    faces.push(lookup.get(key))
  }
  sphere.dispose()
  return { vertices, faces }
}

export function createStones(scene, u, terrain, land) {
  const { path, height, random, routeLength, bank } = land
  const rand = random(41338)
  const between = (a,b) => a + rand()*(b-a)
  const tau = 2 * Math.PI
  const forms = [stoneBase(0),stoneBase(1),stoneBase(3)]
  const rocks = { vertices:[], info:[], faces:[] }
  const shade = { vertices:[], info:[], faces:[] }

  // Store x relative to the stone, so all its vertices wrap on the same frame.
  function vertex(s, dx, z, h, kind, tint) {
    rocks.vertices.push(dx, height(s+dx,z)+h, z)
    rocks.info.push(s,h,kind,tint)
  }

  function tuft(s,z,size) {
    const lean = between(-.5,.5)
    for (let i=0; i<6; i++) {
      const h = size * between(.58,1.18)
      const x = between(-.043,.043), pos = z + between(-.035,.035)
      const dz = h*(lean + between(-.64,.64)), dx = h*between(-.43,.32)
      const w = h*between(.042,.076), tint = rand()
      const base = rocks.vertices.length / 3
      for (const f of [0,.59]) {
        const center = pos + dz*f*f
        const r = w*(1-.62*f)
        for (const side of [-1,1]) vertex(s,x+dx*f,center+side*r,h*f-.009,f,tint)
      }
      vertex(s,x+dx,pos+dz,h,1,tint)
      rocks.faces.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4)
    }
  }

  function shadow(s,z,rx,rz,h,cs,sn,pebble) {
    const steps = pebble ? 1 : 4
    const base = shade.vertices.length / 3
    for (let i=0; i<=steps; ++i) {
      for (let j=0; j<=steps; ++j) {
        const a = 2*i/steps-1, b = 2*j/steps-1
        const dx = 1.56*(cs*rx*a - sn*rz*b) - .17*h
        const zz = z + 1.56*(sn*rx*a + cs*rz*b) + .26*h
        shade.vertices.push(dx,height(s+dx,zz)+.004,zz)
        shade.info.push(s,a,b,pebble ? .38 : .56)
        if (i && j) {
          const c = base+i*(steps+1)+j, d = c-steps-1
          shade.faces.push(d-1,d,c,d-1,c,c-1)
        }
      }
    }
  }

  function stone(s,z,r,pebble=false) {
    const { vertices, faces } = forms[pebble ? 0 : r < .33 ? 1 : 2]
    const base = rocks.vertices.length / 3
    const rx = r, rz = r*between(.59,.92)
    const h = r*(pebble ? between(.42,.83) : between(.7,1.15))
    const a = between(0,tau), cs = Math.cos(a), sn = Math.sin(a)
    const tint = rand(), pitch = between(-.29,.29), tilt = between(-.15,.15)
    const planes = []
    for (let i=0; i<9; ++i) {
      const angle = tau*i/9
      const normal = new THREE.Vector3(Math.cos(angle),between(-.2,.99),Math.sin(angle))
      planes.push(normal.normalize().multiplyScalar(between(.89,1.26)))
    }
    for (const v of vertices) {
      const { x,y,z:w } = v
      let bound = Math.pow(Math.abs(x)**3 + Math.abs(y)**3 + Math.abs(w)**3, 1/3)
      for (const plane of planes) bound = Math.max(bound, v.dot(plane))
      const scale = between(.976,1.024)/bound
      const dx = rx*x*scale, dz = rz*w*scale
      const lift = h*((y+x*pitch+w*tilt)*scale - .075)
      vertex(s,cs*dx-sn*dz,z+sn*dx+cs*dz,lift,pebble ? -2 : -1,tint)
    }
    for (const i of faces) rocks.faces.push(base+i)
    shadow(s,z,rx,rz,h,cs,sn,pebble)
    if (r < .23) return
    // Plant around the foot on the camera side, with space for exposed stone.
    for (let i=0; i<3; ++i) {
      const b = between(1.82,4.52) - a
      const dx = rx*Math.cos(b), dz = rz*Math.sin(b)
      tuft(s+cs*dx-sn*dz,z+sn*dx+cs*dz,between(.13,.26))
    }
  }

  // Uneven outcrops at bends and in open patches. Coordinates are distance
  // along the path, side, setback from that bank, and largest stone radius.
  const groups = [
    [3.4,-1,1.48,.62], [9.8,1,2.85,.45], [16.3,-1,3.6,.58],
    [22.8,1,1.72,.49], [25.2,1,4.76,.37], [34.5,-1,1.32,.52],
    [45.1,-1,3.43,.68], [47.8,1,1.21,.33], [55.4,1,2.96,.56],
    [61.2,1,1.78,.38], [69.4,-1,1.65,.53], [79,-1,4.31,.66],
    [routeLength-3.9,1,2.5,.43]
  ]
  for (const [s,side,setback,r] of groups) {
    const z = path(s) + side*(bank(s,side)+setback)
    stone(s,z,r)
    const phase = between(0,tau)
    const count = Math.floor(between(2,6))
    for (let i=0; i<count; i++) {
      const a = phase + i*2.4, d = r*between(1.05,1.71)
      const x = s + d*Math.cos(a), radius = r*between(.25,.6)
      const offset = side*(z+d*Math.sin(a)-path(x))
      stone(x,path(x)+side*Math.max(offset,bank(x,side)+1.35*radius+.12),radius)
    }
  }
  // Scattered pockets of gravel at the dirt/grass transition.
  for (let i=0; i<31; ++i) {
    const s = rand()*routeLength, side = rand()<.5 ? -1 : 1
    const count = 1 + Math.floor(rand()*3)
    for (let j=0; j<count; ++j) {
      const x = (s + rand()*.57) % routeLength
      const d = Math.max(.81,bank(x,side)+between(-.11,.13))
      stone(x,path(x)+side*d,between(.032,.09),true)
    }
  }

  const position = /* glsl */`
    attribute vec4 info;
    float roadX(){return mod(info.x-travel+21.,len)-21.;}
    float visibility(float x){return smoothstep(-19.,-13.,x)*(1.-smoothstep(27.,44.,x));}
  `
  function add(data,vertexShader,fragmentShader,transparent=false) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(data.vertices,3))
    geo.setAttribute('info',new THREE.Float32BufferAttribute(data.info,4))
    geo.setIndex(data.faces)
    if (!transparent) geo.computeVertexNormals()
    const material = new THREE.ShaderMaterial({
      uniforms:u, side:THREE.DoubleSide, vertexShader:terrain+position+vertexShader,
      fragmentShader, transparent, depthWrite:!transparent, forceSinglePass:true
    })
    const mesh = new THREE.Mesh(geo,material)
    mesh.frustumCulled=false
    scene.add(mesh)
  }
  add(shade,`
    varying vec3 castData;
    void main() {
      float origin=roadX(), x=origin+position.x;
      castData=vec3(info.yz,info.w*visibility(origin));
      vec3 p=vec3(x,position.y+curve(x),position.z-center);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `,`
    varying vec3 castData;
    void main(){
      float a=castData.z*(1.-smoothstep(.18,.89,dot(castData.xy,castData.xy)));
      gl_FragColor=vec4(.026,.057,.086,a);
      #include <colorspace_fragment>
    }
  `,true)
  add(rocks,`
    varying vec3 local, n, world;
    varying vec2 style;
    varying float shadow;
    void main() {
      float origin=roadX(), x=origin+position.x;
      vec3 p=vec3(x,position.y+curve(x),position.z-center);
      float fade=visibility(origin);
      if(fade<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      p.y-=(info.y+.035)*(1.-fade);
      if(info.z>0.) p.z+=.22*info.y*info.z*sin(t*3.+info.x*1.6+position.z*2.6);
      local=vec3(info.x+position.x,info.y,position.z);
      style=info.zw;
      shadow=shade(p.xz,wave(local.xz));
      n=normal;
      world=p;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `,terrain+`
    varying vec3 local, n, world;
    varying vec2 style;
    varying float shadow;
    float grain(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float noiseStone(vec2 p){
      vec2 a=floor(p), b=fract(p);
      b=b*b*(3.-2.*b);
      return mix(mix(grain(a),grain(a+vec2(1.,0.)),b.x),
                 mix(grain(a+vec2(0.,1.)),grain(a+1.),b.x),b.y);
    }
    void main(){
      vec3 flatNormal=normalize(cross(dFdx(world),dFdy(world)));
      vec3 N=normalize(mix(n,flatNormal,.36));
      float sun=dot(N,normalize(vec3(.34,.83,-.53)));
      float key=.60*smoothstep(-.08,.19,sun)+.40*smoothstep(.49,.75,sun);
      vec3 c;
      if(style.x>=0.) {
        c=mix(vec3(.085,.33,.215),mix(vec3(.47,.73,.21),vec3(.86,.94,.34),style.y),style.x);
      } else {
        vec2 uv=local.xz+local.y*vec2(.55,.84);
        float fleck=noiseStone(uv*65.);
        float stain=.53*noiseStone(uv*5.)+.32*noiseStone(uv*19.)+.15*fleck;
        vec3 shadeColor=mix(vec3(.345,.422,.531),vec3(.508,.487,.496),style.y);
        vec3 sunColor=mix(vec3(.788,.841,.862),vec3(.967,.887,.764),style.y);
        c=mix(shadeColor,sunColor,key)+.085*(stain-.5);
        c+=.08*smoothstep(.82,.92,fleck);
        if(style.x> -1.5) {
          float cover=stain+.12*N.y+.095*(1.-smoothstep(.02,.17,local.y));
          float moss=smoothstep(.665,.699,cover);
          vec3 lichen=mix(vec3(.207,.368,.235),vec3(.594,.72,.282),key);
          lichen+=.135*smoothstep(.71,.79,cover);
          c=mix(c,lichen,moss);
          c*=mix(vec3(.62,.72,.66),vec3(1.),smoothstep(.0,.215,local.y));
        }
      }
      c*=1.-vec3(.58,.43,.24)*shadow;
      gl_FragColor=vec4(pow(haze(c,world.x),vec3(2.18)),1.);
      #include <colorspace_fragment>
    }
  `)
}
