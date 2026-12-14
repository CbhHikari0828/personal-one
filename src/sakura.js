import * as THREE from 'three'

const TAU = 2 * Math.PI
const { sin, cos } = Math
const point = (x, y, z) => new THREE.Vector3(x, y, z)
const sun = point(-0.64, 0.74, 0.41).normalize()

function randomSource(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Paint once for the entire grove. Red encodes light, green encodes warmth.
function blossomAtlas() {
  const rand = randomSource(88)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const pen = canvas.getContext('2d')
  function tone(luma, warmth) {
    pen.fillStyle = 'rgb(' + Math.round(luma) + ',' + Math.round(warmth) + ',0)'
  }
  const petal = new Path2D()
  petal.moveTo(0, 0)
  petal.bezierCurveTo(-0.5, -0.51, -0.29, -1.18, -0.05, -1)
  petal.lineTo(0.02, -0.87)
  petal.bezierCurveTo(0.3, -1.21, 0.63, -0.56, 0, 0)
  function flower(x, y, r, light) {
    pen.save()
    pen.translate(x, y)
    pen.rotate(rand() * TAU)
    pen.scale(r, r * (0.38 + 0.62 * rand()))
    const warmth = rand() * 210
    for (let i = 0; i < 5; i++) {
      tone(light + rand() * 56 - 30, warmth)
      pen.fill(petal)
      pen.rotate(TAU / 5)
    }
    tone(light - 95, 172)
    pen.beginPath()
    pen.arc(0, 0, 0.24, 0, TAU)
    pen.fill()
    tone(light + 42, 255)
    pen.fillRect(-0.1, -0.1, 0.17, 0.17)
    pen.restore()
  }

  for (let tile = 0; tile < 16; tile++) {
    pen.save()
    pen.translate((tile % 4 + 0.5) * 256, (Math.floor(tile / 4) + 0.5) * 256)
    const sparse = tile >= 12
    const sprigs = sparse ? 4 : 12
    const phase = rand() * TAU
    for (let j = 0; j < sprigs; j++) {
      const a = phase + TAU * j / sprigs
      const r = j < 3 ? 20 + j * 11 : 50 + 22 * rand()
      const x = cos(a) * r, y = sin(a) * r
      const light = 120 - x * 0.36 - y * 0.55 + 56 * (rand() - 0.5)
      if (!sparse) {
        tone(light - 56, 108)
        pen.beginPath()
        pen.arc(x, y, 27 + rand() * 7, 0, TAU)
        pen.fill()
      }
      for (let i = 0; i < (sparse ? 4 : 15); i++) {
        const angle = rand() * TAU
        const rr = Math.sqrt(rand()) * (sparse ? 25 : 35)
        const dx = cos(angle) * rr, dy = sin(angle) * rr
        const size = sparse ? 13 + rand() * 14 : 7 + rand() * 11
        flower(x + dx, y + dy, size, light - dy + rand() * 86 - 35)
      }
    }
    pen.restore()
  }
  return new THREE.CanvasTexture(canvas)
}

function barkMap() {
  const rand = randomSource(13)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const pen = canvas.getContext('2d')
  pen.fillStyle = '#cfc3c3'
  pen.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 620; ++i) {
    const x = rand() * 256, y = rand() * 256
    const vertical = i < 300
    const w = rand() * (vertical ? 10 : 29) + 1
    const h = rand() * (vertical ? 86 : 3) + 0.7
    pen.fillStyle = rand() < 0.45 ? '#48324651' : '#fff0d859'
    for (const dx of [0, -256]) {
      for (const dy of [0, -256]) pen.fillRect(x + dx, y + dy, w, h)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

let petals, wood
function blossomMaterial() {
  petals ??= blossomAtlas()
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      atlas: { value: petals },
      time: { value: 0 },
      cool: { value: new THREE.Color(0x9c538a) },
      mid: { value: new THREE.Color(0xf583ae) },
      pink: { value: new THREE.Color(0xffc3d7) },
      warm: { value: new THREE.Color(0xfff6ee) }
    },
    fog: true,
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec3 brush;
      uniform float time;
      varying vec2 vUv;
      varying float light;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(time * 1.72 + p.x * 1.7 + p.z * 1.1);
        float shiver = sin(time * 3.3 + dot(p, vec3(4.6, 2.9, 6.1)));
        p.xy += vec2(0.031 * wave, 0.012 * wave + 0.012 * shiver);
        mat4 localToView = modelViewMatrix;
        #ifdef USE_INSTANCING
          localToView *= instanceMatrix;
        #endif
        vec4 mvPosition = localToView * vec4(p, 1.0);
        vec2 scale = vec2(length(localToView[0].xyz), length(localToView[1].xyz));
        mvPosition.xy += brush.xy * scale;
        mvPosition.z += 0.085 * scale.x;
        light = brush.z + wave * 0.013;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform sampler2D atlas;
      uniform vec3 cool, mid, pink, warm;
      varying vec2 vUv;
      varying float light;
      void main() {
        vec4 texel = texture2D(atlas, vUv);
        if (texel.a < 0.45) discard;
        float l = light + (texel.r - 0.5) * 0.64;
        vec3 c = mix(cool, mid, smoothstep(-0.12, 0.38, l));
        c = mix(c, pink, smoothstep(0.32, 0.71, l));
        c = mix(c, warm, smoothstep(0.6, 1.0, l));
        c.b += (0.45 - texel.g) * 0.095;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `
  })
}

function geometry(buffer, attribute) {
  const mesh = new THREE.BufferGeometry()
  mesh.setIndex(buffer.indices)
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(buffer.points, 3))
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(buffer.uv, 2))
  mesh.setAttribute(attribute, new THREE.Float32BufferAttribute(buffer.data, 3))
  return mesh
}

// Root at the meadow surface. Levels 0/1/2 share the same seeded skeleton.
export function createSakura(seed = 1, level = 0) {
  const rand = randomSource(seed * 7193 + 3827)
  const jitter = (s) => (2 * rand() - 1) * s
  const group = new THREE.Group()
  const bark = { indices: [], points: [], uv: [], data: [] }
  const blooms = { indices: [], points: [], uv: [], data: [] }
  const crowns = []
  const shade = new THREE.Color(0x392843)
  const reflected = new THREE.Color(0x774757)
  const direct = new THREE.Color(0xffbd88)
  const twigs = new THREE.Color(0x9a5174)
  const axis = point(0, 0, 1)
  const limbColor = new THREE.Color()

  // Sweep fluted, tapered wood rings along each limb, transporting the frame.
  function branch(nodes, r0, r1, maxLevel = 0) {
    // Consume random values even for omitted detail so LOD changes never
    // reroll subsequent branches, blossom positions or the wind phase.
    const phase = rand() * TAU
    if (level > maxLevel) return
    const thick = r0 > 0.04
    const divisions = level === 0 ? (thick ? 4 : 1) : level === 1 && r0 > 0.09 ? 2 : 1
    const path = divisions > 1 ? new THREE.CatmullRomCurve3(nodes) : null
    const steps = (nodes.length - 1) * divisions
    const sides = level === 0 ? (r0 > 0.1 ? 12 : thick ? 8 : 4)
      : level === 1 ? (r0 > 0.1 ? 6 : 4) : (r0 > 0.1 ? 5 : 3)
    const base = bark.points.length / 3
    const u = point(0, 0, 0), v = u.clone(), dir = u.clone()
    const radial = u.clone()
    let length = 0, prev
    for (let i = 0; i <= steps; ++i) {
      const t = i / steps
      const p = path ? path.getPoint(t) : nodes[i]
      if (i) length += prev.distanceTo(p)
      if (path) path.getTangent(t, dir)
      else dir.subVectors(nodes[Math.min(steps, i+1)], nodes[Math.max(0, i-1)]).normalize()
      if (!i) u.copy(Math.abs(dir.z) < 0.94 ? axis : point(1, 0, 0))
      v.crossVectors(dir, u).normalize()
      u.crossVectors(v, dir).normalize()
      const flare = r0 > 0.24 ? Math.max(0, 0.32 - p.y) * 0.32 : 0
      const radius = r1 + (r0 - r1) * Math.pow(1 - t, 1.22) + flare
      for (let k = 0; k <= sides; ++k) {
        const a = k / sides * TAU
        const ridge = sin(5 * a + phase + t * 1.4)
        const r = radius * (1 + ridge * 0.094 + sin(3 * a - 2 * t) * 0.078)
        radial.copy(u).multiplyScalar(cos(a)).addScaledVector(v, sin(a))
        const nl = radial.dot(sun)
        const rim = Math.max(0, nl - 0.66) * 1.95
        const spot = Math.max(0, 0.36 + 0.47 * sin(p.x*4 + p.y*9 + p.z*3) + 0.22 * ridge)
        limbColor.copy(shade).lerp(reflected, Math.max(0, nl * 0.9 + 0.2))
          .lerp(direct, rim * spot).multiplyScalar(1 + 0.18 * ridge)
        if (r0 < 0.02) limbColor.lerp(twigs, 0.72)
        bark.data.push(limbColor.r, limbColor.g, limbColor.b)
        bark.points.push(p.x + radial.x * r, p.y + radial.y * r, p.z + radial.z * r)
        bark.uv.push(k / sides, length / Math.max(0.5, r0 * TAU))
        if (k && i) {
          const d = base + i * (sides + 1) + k, b = d - sides - 1
          bark.indices.push(b - 1, b, d, b - 1, d, d - 1)
        }
      }
      prev = p
    }
  }

  function spray(p, size, light, sparse = false, maxLevel = 0) {
    const tile = sparse ? 12 + Math.floor(rand() * 4) : Math.floor(rand() * 12)
    const angle = jitter(0.85)
    const w = size * (1 + jitter(0.2)), h = size * (0.88 + jitter(0.21))
    if (level > maxLevel) return
    const i = blooms.points.length / 3
    for (let k = 0; k < 4; k++) {
      const x = k % 2, y = Math.floor(k / 2)
      const dx = (x - 0.5) * w, dy = (y - 0.5) * h
      blooms.points.push(p.x, p.y, p.z)
      blooms.uv.push((tile % 4 + x) / 4, (Math.floor(tile / 4) + y) / 4)
      blooms.data.push(dx * cos(angle) - dy * sin(angle), dx * sin(angle) + dy * cos(angle), light)
    }
    blooms.indices.push(i, i+1, i+2, i+1, i+3, i+2)
  }

  const mirror = rand() > 0.5 ? 1 : -1
  const lean = jitter(0.135)
  const root = point(0, -0.04, 0)
  const ankle = point(-0.06 + jitter(0.12), 0.44, 0)
  const fork = point(0.14 * mirror + jitter(0.12), 1.36 + jitter(0.18), 0)
  const trunk = [root, ankle, fork.clone().add(point(-0.08 * mirror, -0.39, -0.1)), fork]
  for (let i = 0; i < 7; ++i) {
    const a = TAU * i / 7 + jitter(0.18)
    const end = point(cos(a), 0, sin(a)).multiplyScalar(0.67 + jitter(0.22))
    branch([ankle, end.clone().multiplyScalar(0.48).setY(0.064), end.setY(-0.046)], 0.158, 0.008, 1)
  }
  const spread = [1 + jitter(0.12), 1 + jitter(0.12)]
  const flare = [jitter(0.5), jitter(0.5)]
  const bend = (x, y, z) => {
    const side = x < 0 ? 0 : 1
    return point(x * mirror * spread[side] + y * lean + jitter(0.16),
      y + flare[side] * Math.abs(x) / 4 + jitter(0.17), z + jitter(0.21))
  }
  const spine = [...trunk, bend(-0.12, 2.1, -0.04), bend(0.13, 2.86, 0.1),
    bend(-0.33, 3.7, 0.32), bend(-0.04, 4.35, 0.17), bend(-0.31, 5.3, 0.18)]
  branch(spine, 0.255, 0.033, 2)

  // Small flowering shoots at branch forks break up the canopy's lower edge.
  function shoot(node, end) {
    const knee = node.clone().lerp(end, 0.53).add(point(jitter(0.12), jitter(0.07), jitter(0.09)))
    const bud = knee.clone().lerp(end, 0.5).add(point(jitter(0.24), jitter(0.22), jitter(0.12)))
    const visible = end.y < 3.18 ? 1 : 0
    branch([node, knee, end], 0.015, 0.003, visible)
    branch([knee, bud], 0.007, 0.002)
    spray(end, 0.38 + jitter(0.1), 0.46 + jitter(0.12), false, visible)
    spray(bud, 0.25, 0.33 + jitter(0.12))
    spray(knee, 0.16, 0.32, true)
  }

  function crown(node, x, y, z, width, radius = 0.049) {
    const end = bend(x, y, z)
    const near = node.clone().lerp(end, 0.43).add(point(jitter(0.18), jitter(0.18), jitter(0.15)))
    const far = node.clone().lerp(end, 0.76).add(point(jitter(0.15), -0.07, jitter(0.14)))
    branch(level === 2 ? [node, near, end] : [node, near, far, end], radius, 0.009, y < 3.9 ? 2 : 1)
    if (rand() < 0.85) shoot(near, far.clone().add(point(jitter(0.62), jitter(0.46), jitter(0.28))))
    if (y < 4 && rand() < 0.5) shoot(node, near.clone().add(point(jitter(0.35), jitter(0.15), 0.29)))
    crowns.push({ p: end, width })
  }

  for (const sign of [-1, 1]) {
    const height = sign * 0.09 + jitter(0.27)
    const base = sign < 0 ? fork : fork.clone().lerp(spine[4], 0.5)
    const arm = [base, bend(sign * 0.68, 2.03 + height, 0.24 * sign),
      bend(sign * 1.35, 2.22 + height, 0.33 * sign),
      bend(sign * 2.22, 2.55 + height, 0.07), bend(sign * 2.89, 2.94 + height, 0.29 * sign),
      bend(sign * 3.7, 3.12 + height, 0.09)]
    const bent = [arm[0]]
    for (let j = 1; j < arm.length; j++) {
      const mid = arm[j - 1].clone().lerp(arm[j], 0.52)
      mid.y += 0.085 * sin(j * 2.7 + seed)
      bent.push(mid, arm[j])
    }
    branch(level === 2 ? arm : bent, 0.134, 0.025, 2)
    const up = [arm[1], bend(sign * 0.98, 2.73, -0.24), bend(sign * 1.08, 3.57, -0.55),
      bend(sign * 1.68, 4.28, -0.49)]
    branch(up, 0.095, 0.025, 2)
    crown(arm[5], sign * 4.04, 3.39 + height, 0.12, 0.8, 0.025)
    crown(arm[4], sign * 3.53, 2.98 + height, 0.95, 0.95)
    crown(arm[4], sign * 3.13, 3.91 + height, -0.13, 0.93)
    crown(arm[3], sign * 3.47, 3.24 + height, -1.11, 1.07)
    crown(arm[3], sign * 2.52, 3.4 + height, 1.08, 0.97)
    crown(arm[2], sign * 2.21, 2.87 + height, -1.34, 0.95)
    crown(arm[2], sign * 1.73, 3.34 + height, 0.86, 0.71)
    crown(up[2], sign * 2.35, 4.38 + height, 0.45, 1.09)
    crown(up[3], sign * 1.54, 4.87 + height, -0.41, 1.15)
    crown(up[1], sign * 1.88, 3.85 + height, -1.46, 1.12)
    crown(spine[5], sign * 1.07, 4.27 + height, 1.24, 1.04)
    crown(spine[4], sign * 0.81, 3.16 + height, -1.4, 0.88)
  }
  crowns.push({ p: spine.at(-1), width: 1.12 })
  crown(spine[4], -0.2, 3.74, -1.53, 1.1)
  crown(spine[5], 0.21, 3.52, 1.82, 1.08)
  crown(spine[6], -0.34, 4.61, 1.2, 1.05)
  crown(spine[6], 0.67, 5.1, -0.53, 1.13)

  if (seed % 3) {
    const knot = spine[4]
    const tip = knot.clone().add(point(0.72 * mirror, 0.36, 0.74))
    shoot(knot, tip)
    shoot(knot.clone().lerp(tip, 0.25), tip.clone().add(point(0.34 * mirror, -0.21, 0.03)))
  }

  // Bake sun occlusion between the three-dimensional crowns, then shade each
  // smaller spray using its own outward facing direction.
  const delta = point(0, 0, 0)
  for (const { p, width } of crowns) {
    let shade = 0
    for (const other of crowns) {
      delta.subVectors(other.p, p)
      const distance = delta.dot(sun)
      if (distance <= 0) continue
      const offset = delta.lengthSq() - distance * distance
      shade += Math.exp(-1.6 * offset / other.width ** 2 - 0.44 * distance)
    }
    const ambient = 0.63 + 0.087 * (p.y - 4) - Math.min(shade * 0.27, 0.33) + jitter(0.046)
    // Broaden retained clusters slightly to cover omitted twigs and shoots.
    spray(p, width * (level === 2 ? 1.78 : 1.25), ambient - 0.13, false, 2)
    for (let i = 0; i < 12; ++i) {
      const angle = TAU * i / 12 + jitter(0.29)
      const y = i % 3 === 0 ? -0.57 : i % 3 === 1 ? 0.75 : 0.09
      const d = point(cos(angle), y + jitter(0.39), sin(angle)).normalize()
      const normalLight = d.dot(sun)
      const offset = d.clone().multiply(point(0.77, 0.49, 0.63)).multiplyScalar(width * (1 + jitter(0.24)))
      const tip = p.clone().add(offset)
      const elbow = p.clone().lerp(tip, 0.55).add(point(jitter(0.09), -0.085, jitter(0.08)))
      const light = ambient + 0.26 * normalLight + jitter(0.07)
      branch([p, elbow, tip], 0.018, 0.003)
      const tipSize = level === 0 ? 0.65 : level === 1 ? 0.75 : 1.0
      spray(tip, width * (tipSize + jitter(0.18)), light, false, i % 2 ? 1 : 2)
      spray(elbow, width * (0.54 + jitter(0.1)), light - 0.1, false, 1)
      for (let k = 0; k < 3; ++k) {
        const shift = point(jitter(0.23), jitter(0.18), jitter(0.21))
        const tail = tip.clone().add(shift)
        spray(tail, 0.29 + jitter(0.13), light + shift.y * 0.4 + jitter(0.07), k === 2)
        if (!k && rand() < 0.42) {
          const last = tail.clone().add(point(jitter(0.11), -0.16 - rand() * 0.16, jitter(0.14)))
          branch([tip, tail, last], 0.007, 0.002)
          spray(last, 0.23 + jitter(0.06), light, true)
          spray(tail.clone().lerp(last, 0.51), 0.24, light - 0.07, true)
        }
      }
    }
  }
  wood ??= new THREE.MeshBasicMaterial({ map: barkMap(), vertexColors: true })
  const flowers = blossomMaterial()
  const canopy = geometry(blooms, 'brush')
  // Include the billboards' shader offsets in the frustum test.
  canopy.computeBoundingSphere()
  canopy.boundingSphere.radius += level === 2 ? 1.5 : 0.96
  group.add(new THREE.Mesh(geometry(bark, 'color'), wood))
  group.add(new THREE.Mesh(canopy, flowers))
  const phase = TAU * rand()
  group.userData.update = (t) => { flowers.uniforms.time.value = t + phase }
  return group
}
