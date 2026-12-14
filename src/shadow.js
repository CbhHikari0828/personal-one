import * as THREE from 'three'

// Project the animated silhouette onto the flat trail along the sun direction.
// A small local mask avoids covering the entire landscape in a shadow atlas.
export function createShadow(renderer, scene, runner) {
  const target = new THREE.WebGLRenderTarget(256,256,{depthBuffer:false})
  const projector = new THREE.OrthographicCamera(-4,4,4,-4,-5,5)
  projector.layers.set(1)
  const subject = new THREE.Scene()
  runner.traverse(node => {
    if(node.isMesh && node.material.side!==THREE.BackSide)node.layers.enable(1)
  })
  subject.add(runner)
  scene.add(subject)
  const projection = new THREE.ShaderMaterial({
    side:THREE.DoubleSide,depthTest:false,depthWrite:false,
    vertexShader:`
      void main(){
        vec3 point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=vec4((point.xz+vec2(-.35,.68)*(point.y+.155*point.x)/.94575)*.5,0.,1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'
  })
  return {
    texture:target.texture,
    update(){
      subject.overrideMaterial=projection
      renderer.setRenderTarget(target)
      renderer.render(subject,projector)
      subject.overrideMaterial=null
      renderer.setRenderTarget(null)
    }
  }
}
