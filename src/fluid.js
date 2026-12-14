import * as THREE from 'three'

// All spatial operations use units of the viewport's shorter side. This keeps
// vortices circular, even when the camera switches between landscape and portrait.
const header = /* glsl */ `
  uniform sampler2D field, auxiliary;
  uniform vec2 cell, aspect;
  uniform float dt;
  varying vec2 uv0;
  #define E vec2(cell.x, 0.)
  #define N vec2(0., cell.y)
`

const advection = /* glsl */ `
  uniform vec4 stroke;
  uniform bool injecting;

  void main() {
    vec4 current = texture2D(field, uv0);
    vec2 mid = uv0 - 0.5 * dt * current.xy;
    vec2 source = uv0 - dt * texture2D(field, mid).xy;
    vec3 advected = texture2D(field, source).xyz;
    vec2 v = advected.xy * aspect * exp(-2. * dt);
    float dye = advected.z * exp(-1.85 * dt);

    if (injecting) {
      // The entire segment receives dye, so coalesced input events stay smooth.
      vec2 path = (stroke.zw - stroke.xy) * aspect;
      vec2 pos = (uv0 - stroke.xy) * aspect;
      float t = clamp(dot(path, pos) / max(dot(path, path), 1.e-8), 0., 1.);
      vec2 offset = pos - t * path;
      float r2 = dot(offset, offset);
      float speed = length(path);
      vec2 dir = path / max(speed, 0.00001);
      vec2 normal = vec2(-dir.y, dir.x);
      float wave = sin(dot(uv0 * aspect, vec2(37., 24.)) + 0.8 * sin(uv0.x * 82.));
      float force = min(speed * 22., 0.88);
      vec2 swirl = vec2(-offset.y, offset.x);
      vec2 impulse = dir * 0.58 + wave * (normal * 0.32 + swirl * 27.);
      v += impulse * force * exp(-460. * r2);
      float ink = min(speed * 42., 0.98) * exp(-2900. * r2);
      if (speed < 0.00001) {
        // A tap sends a small rotating pulse through the nearby petals.
        v += (offset + swirl) * 24. * exp(-410. * r2);
        ink = exp(-2800. * pow(abs(length(offset) - 0.027), 2.));
      }
      dye = mix(dye, 1., ink);
    }
    gl_FragColor = vec4(v / aspect, dye, current.w);
  }
`

// Start the pressure solve with the previous pressure, lightly damped.
// The grid has square cells, so all finite differences use the same scale.
const divergence = /* glsl */ `
  void main() {
    vec4 l = texture2D(field, uv0 - E);
    vec4 r = texture2D(field, uv0 + E);
    vec4 b = texture2D(field, uv0 - N);
    vec4 t = texture2D(field, uv0 + N);
    vec2 dx = 0.5 * (r.xy - l.xy) * aspect;
    vec2 dy = 0.5 * (t.xy - b.xy) * aspect;
    float div = dx.x + dy.y;
    float curl = dx.y - dy.x;
    float pressure = 0.25 * (0.72 * (l.w + r.w + b.w + t.w) - div);
    gl_FragColor = vec4(pressure, div, curl, 0.);
  }
`

const jacobi = /* glsl */ `
  void main() {
    vec4 center = texture2D(auxiliary, uv0);
    float sum = texture2D(auxiliary, uv0 + E).x + texture2D(auxiliary, uv0 - E).x
              + texture2D(auxiliary, uv0 + N).x + texture2D(auxiliary, uv0 - N).x;
    gl_FragColor = vec4(0.25 * (sum - center.y), center.yz, 0.);
  }
`

const projection = /* glsl */ `
  void main() {
    vec4 center = texture2D(auxiliary, uv0);
    vec4 l = texture2D(auxiliary, uv0 - E);
    vec4 r = texture2D(auxiliary, uv0 + E);
    vec4 b = texture2D(auxiliary, uv0 - N);
    vec4 t = texture2D(auxiliary, uv0 + N);
    vec3 state = texture2D(field, uv0).xyz;
    vec2 v = state.xy * aspect - 0.5 * vec2(r.x - l.x, t.x - b.x);

    // Restore eddies that semi-Lagrangian advection tends to blur away.
    vec2 spin = vec2(abs(t.z) - abs(b.z), abs(l.z) - abs(r.z));
    v += spin * (9. * dt * center.z / (0.001 + length(spin)));
    v /= max(1., length(v));
    vec2 edge = min(uv0, 1. - uv0) / cell;
    v *= smoothstep(vec2(0.), vec2(2.5), edge);
    gl_FragColor = vec4(v / aspect, state.z, center.x);
  }
`

/**
 * Screen-space fluid for a Three.js WebGLRenderer.
 * splat(x, y, dx, dy) uses normalized UV coordinates, +Y up, with displacement
 * since the previous pointer event. Call update(dt) once per frame, in seconds.
 * texture is stable through resizes. RG = signed velocity (UV/s), B = wake
 * intensity [0, 1], A = internal pressure. Sample it after update().
 */
export function createFluid(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float') &&
      !renderer.extensions.has('EXT_color_buffer_half_float')) {
    // Keep the scene renderable on GPUs without writable floating-point buffers.
    const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1)
    texture.needsUpdate = true
    return { texture, splat() {}, update() {}, resize() {}, dispose: () => texture.dispose() }
  }

  const targets = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false
  }))
  const [output, advected, ping, pong] = targets
  const uniforms = {
    aspect: { value: new THREE.Vector2() },
    cell: { value: new THREE.Vector2() },
    dt: { value: 0 },
    stroke: { value: new THREE.Vector4() },
    injecting: { value: false },
    field: { value: null },
    auxiliary: { value: null }
  }
  const passes = [advection, divergence, jacobi, projection].map(code => new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 uv0;
      void main() {
        uv0 = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: header + code,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false
  }))
  const camera = new THREE.Camera()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3))
  const triangle = new THREE.Mesh(geometry, passes[0])
  triangle.frustumCulled = false
  let lifetime = 0

  function clear() {
    const previous = renderer.getRenderTarget()
    const color = renderer.getClearColor(new THREE.Color())
    const alpha = renderer.getClearAlpha()
    renderer.setRenderTarget(output)
    renderer.setClearColor(0, 0)
    renderer.clear(true, false, false)
    renderer.setClearColor(color, alpha)
    renderer.setRenderTarget(previous)
    lifetime = 0
    uniforms.injecting.value = false
  }

  function resize(width, height) {
    if (!(width > 0 && height > 0)) return
    const scale = Math.min(180 / Math.min(width, height), 352 / Math.max(width, height))
    const w = Math.max(2, Math.round(width * scale))
    const h = Math.max(2, Math.round(height * scale))
    if (w === output.width && h === output.height) return
    for (const target of targets) target.setSize(w, h)
    uniforms.cell.value.set(1 / w, 1 / h)
    uniforms.aspect.value.set(w, h).divideScalar(Math.min(w, h))
    clear()
  }
  const size = renderer.getSize(new THREE.Vector2())
  resize(size.x, size.y)

  function splat(x, y, dx = 0, dy = 0) {
    const s = uniforms.stroke.value
    if (!uniforms.injecting.value) s.set(x - dx, y - dy, x, y)
    s.z = x
    s.w = y
    uniforms.injecting.value = true
    lifetime = 2.5
  }

  function draw(material, target) {
    triangle.material = material
    renderer.setRenderTarget(target)
    renderer.render(triangle, camera)
  }

  function update(dt) {
    if (!lifetime || dt <= 0) return
    uniforms.dt.value = Math.min(0.05, dt)
    lifetime -= uniforms.dt.value
    if (lifetime <= 0) return clear()

    const previous = renderer.getRenderTarget()
    const autoClear = renderer.autoClear
    try {
      renderer.autoClear = false
      uniforms.field.value = output.texture
      draw(passes[0], advected)
      uniforms.injecting.value = false
      uniforms.field.value = advected.texture
      draw(passes[1], ping)
      for (let i = 0; i < 2; ++i) {
        uniforms.auxiliary.value = ping.texture
        draw(passes[2], pong)
        uniforms.auxiliary.value = pong.texture
        draw(passes[2], ping)
      }
      uniforms.auxiliary.value = ping.texture
      draw(passes[3], output)
    } finally {
      renderer.autoClear = autoClear
      renderer.setRenderTarget(previous)
    }
  }

  function dispose() {
    for (const pass of passes) pass.dispose()
    for (const target of targets) target.dispose()
    geometry.dispose()
  }

  return { texture: output.texture, splat, update, resize, dispose }
}
