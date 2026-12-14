import * as THREE from 'three'

// Longitude, height in the clear sky, phase, distance, wingspan.
const flock = [
  [-.172, .30, .55, 79, .78],
  [-.090, .23, 2.1, 66, .95],
  [ .066, .368,4.2, 74, .85],
  [ .219, .16, 1.5, 94, .77],
  [ .285, .22, 5.3, 89, .73]
]

// Sections from shoulder to the swept tips. Each row describes the
// half-span, arch and the leading and trailing edges of the wing.
const wing = [
  [.015,  .0,   .107, -.075],
  [.087, .047,  .124, -.065],
  [.174, .077,  .128, -.026],
  [.263, .089,  .105, -.009],
  [.355, .073,  .047, -.043],
  [.441, .033, -.033, -.092],
  [.500,-.012, -.13,  -.13]
]
const {sin, cos} = Math

export function createSwifts(scene, night) {
  const positions = [], colors = [], indices = []
  const breast = new THREE.Color('#283b54')
  const feathers = new THREE.Color('#3b5067')
  const distant = new THREE.Color('#678aab')
  const birds = flock.map(([longitude, altitude, phase, depth, span]) => {
    const offset = positions.length / 3
    const haze = (depth - 64) / 52
    const add = tint => {
      positions.push(0,0,0)
      colors.push(...tint.clone().lerp(distant,haze).toArray())
    }
    for (let i = 0; i < 7; i++) add(breast)
    // Narrow breast, a pointed beak and a forked tail.
    for (const i of [0,1,2, 1,2,3, 1,3,4, 2,3,5, 3,4,6, 3,5,6]) indices.push(offset+i)
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < wing.length; i++) {
        const k = positions.length / 3
        add(feathers)
        add(breast)
        if (i) indices.push(k-2,k-1,k,k-1,k,k+1)
      }
    }
    return {offset,longitude,altitude,phase,depth,span}
  })
  const geometry = new THREE.BufferGeometry()
  const coords = new THREE.Float32BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage)
  geometry.setIndex(indices)
  geometry.setAttribute('position',coords)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  const material = new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, side:THREE.DoubleSide, fog:false,
    depthTest:true, depthWrite:false, forceSinglePass:true
  })
  const birdsMesh = new THREE.Mesh(geometry, material)
  birdsMesh.name = 'Swifts'
  birdsMesh.frustumCulled = false
  scene.add(birdsMesh)

  const point = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const orientation = new THREE.Euler(0,0,0,'ZYX')
  const transform = new THREE.Matrix4()
  let cursor = 0
  function vertex(x,y,z) {
    point.set(x,y,z).applyMatrix4(transform)
    coords.setXYZ(cursor++,point.x,point.y,point.z)
  }
  return (t,yaw,aspect,camera) => {
    material.opacity = .79*(1-THREE.MathUtils.smoothstep(night.value,.04,.82))
    birdsMesh.visible = material.opacity > .01
    if (!birdsMesh.visible) return

    // Use the same pitch-dependent sky height as the panorama. Positions
    // remain far inside the perspective frustum so real canopies occlude them.
    birdsMesh.position.copy(camera.position)
    birdsMesh.quaternion.copy(camera.quaternion)
    const pitch = Math.asin(camera.matrixWorld.elements[9])
    const sky = THREE.MathUtils.clamp(.386-.52*(pitch-.45),.22,.53)
    const spacing = Math.min(1,aspect*1.25)
    const drift = .375+.118*sin(.118*t-.24)-.41*sin(yaw)
    const fovHeight = 2/camera.projectionMatrix.elements[5]

    for (const bird of birds) {
      const {offset,longitude,altitude,phase,depth,span} = bird
      const turn = (.201+.009*phase)*t+phase
      const distance = depth+5*cos(turn)
      const frame = fovHeight*distance
      const lateral = longitude+.067*sin(turn)+.021*sin(.34*t+2.5*phase)
      const high = altitude+.046*sin(turn+.41)+.027*sin(.53*t+phase)
      const x = frame*((drift-.5)*aspect+spacing*lateral)-camera.position.z*.38
      const y = frame*(.5-sky*high)
      // A broad bank follows each turn. The outer flight feathers trail the
      // shoulders during short, independently timed bursts of wingbeats.
      const bank = .43*sin(turn-.9)+.11*cos(t*1.03+phase)
      orientation.set(-.55+.16*cos(turn),.74*cos(turn)+.19,bank)
      transform.makeRotationFromEuler(orientation).scale(scale.setScalar(span*1.14))
      transform.setPosition(x,y,-distance)
      const flap = THREE.MathUtils.smoothstep(sin(t*(.86+.049*phase)+phase),.82,.998)
      const beat = t*(21.6+phase*.89)+phase
      const tail = -.023+.018*sin(beat)*flap
      cursor = offset
      vertex(0,.029,.223)
      vertex(-.063,0,.072)
      vertex(.063,0,.072)
      vertex(0,-.018,-.081)
      vertex(-.108,tail,-.298)
      vertex(.108,tail,-.298)
      vertex(0,tail,-.175)
      for (let side=-1;side<=1;side+=2) {
        for (const [r,arch,lead,trail] of wing) {
          const angle = .068*sin(t*1.67+phase+side*.38)+flap*.78*sin(beat-r*2.2)
          const reach = r*cos(angle)*side
          const lift = arch+r*sin(angle)
          vertex(reach,lift,lead)
          vertex(reach,lift-.022*(1-2*r),trail)
        }
      }
    }
    coords.needsUpdate = true
  }
}
