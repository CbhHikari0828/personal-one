import * as THREE from 'three'

// The rays open from a common wrist. The skin between adjacent rays pulls
// inwards at the trailing edge, leaving a succession of curved, tapered tips.
export function makeWings(torso) {
  const clock = { value: 0 }
  const point = (x, y, z) => new THREE.Vector3(x, y, z)
  const wrist = point(-.274, .352, .403)
  const root = point(-.06, .194, .043)
  const shoulder = new THREE.CubicBezierCurve3(root, point(-.152,.135,.268), point(-.246,.186,.372), wrist)
  const rays = [
    [[-.435,.294,.712],[-.756,.179,1.044],[-.98,-.104,.986]],
    [[-.417,.268,.548],[-.58,.172,.662],[-.691,.062,.681]],
    [[-.35,.25,.432],[-.428,.175,.454],[-.509,.086,.45]],
    [[-.278,.193,.317],[-.205,.098,.235],[-.082,.061,.043]],
    [shoulder.v2.toArray(),shoulder.v1.toArray(),root.toArray()]
  ].map(row => new THREE.CubicBezierCurve3(wrist, ...row.map(p => point(...p))))
  const edges = [
    [[-.829,.137,.953],[-.51,.187,.705]],
    [[-.552,.218,.681],[-.439,.239,.464]],
    [[-.437,.223,.422],[-.251,.128,.255]],
    [[-.08,.091,.043],[-.064,.15,.043]]
  ].map(([a,b],i) => new THREE.CubicBezierCurve3(rays[i].v3,point(...a),point(...b),rays[i+1].v3))

  // Both the membrane and its frame deform with the same wave. Inertia
  // increases with distance from the shoulder and with the rearward sweep.
  const vertexShader = `
    uniform float clock;
    varying vec2 st;
    void main() {
      st = uv;
      vec3 p = position;
      float d = max(0., abs(p.z) - .1);
      float tail = max(0., -p.x - .14);
      float bend = .08*sin(2.8*clock - d*1.79)
                 + .023*sin(9.24*clock - d*2.4 + sign(p.z)*.49);
      float wave = .072*sin(5.1*clock - tail*4. + d*1.3);
      p.y += bend*d + wave*tail;
      p.x += .037*d*sin(3.1*clock - d*1.8);
      p.z += sign(p.z)*tail*(.035*sin(3.5*clock - tail*3.) - .23*wave);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
    }`
  const skin = new THREE.ShaderMaterial({
    uniforms: { clock }, vertexShader,
    side: THREE.DoubleSide,
    fragmentShader: `
      varying vec2 st;
      void main() {
        float u = st.x;
        float v = fract(st.y);
        // Violet shade at the ribs opens into a luminous lilac trailing edge.
        vec3 shade = vec3(.355,.292,.53);
        vec3 lilac = vec3(.665,.588,.791);
        vec3 veil = vec3(.947,.857,.942);
        float arch = sin(3.1415926*v);
        float light = u + .13*arch - .16*(1.-v);
        vec3 c = mix(shade,lilac,smoothstep(.0,.64,light));
        c = mix(c,veil,smoothstep(.49,1.12,light));
        c *= .83 + .17*smoothstep(.03,.17,v);
        c *= 1. - .14*(1.-smoothstep(.03,.095,1.-v));
        c += .054*smoothstep(.19,.245,v)*smoothstep(.64,.90,u);
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const frame = new THREE.ShaderMaterial({
    uniforms: { clock }, vertexShader,
    side: THREE.DoubleSide,
    fragmentShader: `
      varying vec2 st;
      void main() {
        vec3 ivory = mix(vec3(.53,.47,.73),vec3(1.,.98,1.),smoothstep(.36,.82,st.y));
        vec3 ink = vec3(.017,.01,.038);
        vec3 c = mix(ink,ivory,smoothstep(.47,.66,st.y));
        if (st.x < 0.) c = ink;
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })

  function grid(material) {
    const positions = [], uvs = [], indices = []
    function patch(rows, cols, sample) {
      for (const side of [-1, 1]) {
        for (let i = 0; i <= rows; ++i) {
          for (let j = 0; j <= cols; ++j) {
            const [p,u,v] = sample(i/rows, j/cols)
            const k = positions.length/3
            positions.push(p.x, p.y, p.z*side)
            uvs.push(u,v)
            if (j && i) indices.push(k-cols-2,k-cols-1,k, k-cols-2,k,k-1)
          }
        }
      }
    }
    function finish() {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      geometry.setIndex(indices)
      const mesh = new THREE.Mesh(geometry, material)
      mesh.frustumCulled = false
      torso.add(mesh)
    }
    return { patch, finish }
  }

  const membrane = grid(skin)
  const bones = grid(frame)
  const up = point(-.85,.52,0)
  function spar(ray, thickness, end, ink = false) {
    bones.patch(16,8,(u,v) => {
      const a = 2*Math.PI*v
      const r = thickness*(1-u)**.79 + end
      const tangent = ray.getTangent(u)
      const across = point(0,0,0).crossVectors(tangent,up).normalize()
      const normal = point(0,0,0).crossVectors(across,tangent)
      const p = ray.getPoint(u).addScaledVector(normal, r*Math.cos(a)).addScaledVector(across,r*Math.sin(a))
      return [p,ink ? -1 : u,Math.cos(a)]
    })
  }
  spar(shoulder,.002,.018)
  // A small inward claw at the wrist and a second spur on the leading bone.
  const claw = new THREE.CubicBezierCurve3(wrist, point(-.263,.371,.385),
    point(-.255,.391,.358), point(-.253,.398,.323))
  spar(claw,.033,.001)
  const knuckle = rays[0].getPoint(.39)
  const spur = new THREE.CubicBezierCurve3(knuckle, point(-.5,.293,.76),
    point(-.51,.297,.772), point(-.515,.301,.782))
  spar(spur,.023,.001)
  for (let k = 0; k < rays.length - 1; ++k) {
    if (k < 3) spar(rays[k],k === 0 ? .022 : .008,.004)
    spar(edges[k],0,.0058,true)
    // Match the curved outer hem exactly while retaining the arch of each rib.
    membrane.patch(16,16,(u,v) => {
      const p = rays[k].getPoint(u).lerp(rays[k+1].getPoint(u),v)
      const chord = rays[k].v3.clone().lerp(rays[k+1].v3,v)
      p.addScaledVector(edges[k].getPoint(v).sub(chord),u*u)
      p.y -= .042*Math.sin(v*Math.PI)*Math.sin(u*Math.PI)
      return [p,u,k+v]
    })
  }
  bones.finish()
  membrane.finish()
  return time => { clock.value = time }
}
