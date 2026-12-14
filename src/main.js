import * as THREE from 'three'
import { createShadow } from './shadow.js'
import { whiteDragon } from './dragon.js'
import { createRunner } from './runner.js'
import { createMeadow,routeLength,follow } from './meadow.js'
import { createFluid } from './fluid.js'
import { createPetals } from './petals.js'
import { sky,createPost } from './atmosphere.js'

const $=selector=>document.querySelector(selector)
const canvas=$('#scene')
const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})
if(!context) {
  $('#trouble').hidden=false
  throw new Error('此浏览器无法启动 WebGL 2')
}
const renderer=new THREE.WebGLRenderer({canvas,context,alpha:false,antialias:false})
const scene=new THREE.Scene()
scene.fog=new THREE.Fog(0xbbdaf1,18,86)
const camera=new THREE.PerspectiveCamera(54,1,.055,130)

const night={value:0}
const tone=new THREE.Vector3(1,0,0)
const goal=tone.clone()
const flow=createFluid(renderer)
const post=createPost(renderer,flow.texture,night)
const loading=sky(scene,night)
const runner=createRunner(whiteDragon)
const shadow=createShadow(renderer,scene,runner.group)
const query=new URLSearchParams(location.search)
const seed=query.has('seed')?Number(query.get('seed'))>>>0:crypto.getRandomValues(new Uint32Array(1))[0]
const meadow=createMeadow(scene,flow.texture,shadow.texture,seed)
const drift=createPetals(scene,flow.texture,seed)
const playing=!query.has('still')
const stamp=Number(query.get('still'))
let time=Number.isFinite(stamp)?Math.max(0,stamp):0
const duration=routeLength/3.8
let aspect=1
function resize(){
  const w=innerWidth,h=innerHeight
  aspect=w/h
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(2650000/w/h)))
  renderer.setSize(w,h,false)
  flow.resize(w,h)
  post.resize(w,h)
  camera.aspect=aspect
  camera.fov=aspect<.72?51:47
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize',resize)
const panorama=await loading
let prev=performance.now()
let dirty=3
const drag={id:null,start:0,at:0,yaw:0,target:0,delay:0}
const maxZoom=4.35
let zoom=query.has('close')?maxZoom:0
let zoomGoal=zoom
function tick(now) {
  const dt=Math.max(0,Math.min(.055,(now-prev)/1000))
  prev=now
  if(playing)time+=dt*(.852+.064*Math.sin(time*1.15)+.042*Math.sin(time*.59+.2)+.017*Math.cos(time*3.66))
  if(!playing&&dirty<=0&&tone.distanceToSquared(goal)<1e-7)return
  dirty-=dt
  const f=(time/duration)%1
  flow.update(dt)
  tone.lerp(goal,1-Math.exp(-dt*3.4))
  const travel=f*routeLength
  drag.delay-=dt
  if(drag.id===null && drag.delay<0)drag.target=0
  drag.yaw=THREE.MathUtils.damp(drag.yaw,drag.target,drag.id===null?3.9:12,dt)
  zoom=THREE.MathUtils.damp(zoom,zoomGoal,3.5,dt)
  const yaw=follow(camera,runner.group,time,travel,aspect,drag.yaw,zoom)
  camera.updateMatrixWorld()
  meadow(time,travel)
  panorama(time,yaw,aspect,camera)
  drift(time,travel,aspect)
  runner.update(time+.599,3.8)
  shadow.update()
  post.render(scene,camera,time,tone)
}
renderer.setAnimationLoop(tick)
canvas.addEventListener('webglcontextrestored',()=>location.reload())
window.addEventListener('resize',()=>dirty=1)
document.addEventListener('visibilitychange',()=>{prev=performance.now()})

let pointer=null
function stir(e){
  const x=e.clientX/innerWidth, y=1-e.clientY/innerHeight
  if(e.type==='pointerdown'&&e.isPrimary){
    canvas.setPointerCapture(e.pointerId)
    drag.id=e.pointerId
    drag.start=x
    drag.at=drag.yaw
    drag.target=drag.yaw
  }
  if(e.pointerId===drag.id){
    drag.target=THREE.MathUtils.clamp(drag.at+(x-drag.start)*.65,-.265,.265)
  }
  if(pointer && e.type==='pointermove'){
    const dx=x-pointer.x,dy=y-pointer.y
    if(dx||dy)flow.splat(x,y,dx,dy)
  }else if(e.type==='pointerdown')flow.splat(x,y,0,0)
  pointer={x,y}
  dirty=3
}
canvas.addEventListener('lostpointercapture',e=>{
  if(e.pointerId===drag.id){
    drag.id=null
    drag.delay=.45
    dirty=3.5
  }
})
canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey)return
  zoomGoal=THREE.MathUtils.clamp(zoomGoal-e.deltaY*.0027,-1.15,maxZoom)
  dirty=Math.max(2,dirty)
},{passive:true})
canvas.addEventListener('dblclick',()=>{
  zoomGoal=zoomGoal>maxZoom/2?0:maxZoom
  dirty=3
})
canvas.addEventListener('pointermove',stir)
canvas.addEventListener('pointerdown',stir)
canvas.addEventListener('pointerleave',()=>pointer=null)

const presets=[
  ['晴昼',$('#weather').innerHTML],
  ['暮色','<path d="M2 17h20m-17 3h14M7 14a5 5 0 0 1 10 0M12 2v3M2 13h2m16 0h2M4 6l2 2m12 0 2-2"/>'],
  ['月夜','<path d="M20.6 15.1A9 9 0 0 1 9 3a9.2 9.2 0 1 0 11.6 12.1Z"/><path d="M17 3v5m-2.5-2.5h5"/>']
]
let mode=0
function change(direction) {
  mode=(mode+direction+3)%3
  $('.preset span').textContent=presets[mode][0]
  $('#weather').innerHTML=presets[mode][1]
  goal.set(0,0,0).setComponent(mode,1)
  dirty=3
}
$('#prev').onclick=()=>change(-1)
$('#next').onclick=()=>change(1)
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat)return
  if(e.key==='ArrowRight')change(1)
  if(e.key==='ArrowLeft')change(-1)
})
